-- Знание: тест в начале урока с интервальным повторением.
-- Вопросы лежат в базе, правильный ответ клиенту не отдаётся: он проверяется функцией tlc_knowledge_answer.
-- Вопрос показывается ученику, пока он новый или пришёл срок повторения (1, 3, 7, 21, 60 дней).
-- Каждый верный ответ даёт очки «Знания», у вопроса они свои: чем сложнее, тем больше (поле points).
-- В сутки (по времени Алматы) очки приносят первые четыре отвеченных вопроса. Ошибка возвращает
-- вопрос через час и сбрасывает ступень.
begin;

create table if not exists tlc_learning.knowledge_questions (
  id uuid primary key default gen_random_uuid(),
  concept text not null,
  rank_index integer not null check (rank_index between 0 and 7),
  prompt text not null,
  options text[] not null check (cardinality(options) between 2 and 6),
  correct text not null,
  explanation text,
  points integer not null default 1 check (points between 1 and 50),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint knowledge_correct_in_options check (correct = any (options))
);

create table if not exists tlc_learning.knowledge_progress (
  student_id uuid not null references auth.users(id) on delete cascade,
  question_id uuid not null references tlc_learning.knowledge_questions(id) on delete cascade,
  box integer not null default 0 check (box between 0 and 4),
  due_at timestamptz not null default now(),
  last_answered_at timestamptz,
  primary key (student_id, question_id)
);

create table if not exists tlc_learning.knowledge_log (
  id bigint generated always as identity primary key,
  student_id uuid not null references auth.users(id) on delete cascade,
  question_id uuid not null references tlc_learning.knowledge_questions(id) on delete cascade,
  answered_at timestamptz not null default now(),
  correct boolean not null,
  points integer not null default 0 check (points between 0 and 50)
);
create index if not exists knowledge_log_student_time on tlc_learning.knowledge_log (student_id, answered_at);

alter table tlc_learning.knowledge_questions enable row level security;
alter table tlc_learning.knowledge_progress enable row level security;
alter table tlc_learning.knowledge_log enable row level security;
revoke all on tlc_learning.knowledge_questions, tlc_learning.knowledge_progress, tlc_learning.knowledge_log from anon, authenticated;

-- Сколько вопросов и очков ученик получил сегодня (сутки по времени Алматы).
create or replace function tlc_learning.knowledge_today(p_student uuid)
returns table (answered integer, points integer)
language sql stable security definer set search_path = ''
as $$
  select count(*)::integer, coalesce(sum(l.points), 0)::integer
  from tlc_learning.knowledge_log l
  where l.student_id = p_student
    and l.answered_at >= (date_trunc('day', now() at time zone 'Asia/Almaty') at time zone 'Asia/Almaty');
$$;

create or replace function public.tlc_knowledge_quiz(p_rank integer)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_rank integer := least(greatest(coalesce(p_rank, 0), 0), 7);
  v_answered integer;
  v_points integer;
  v_left integer;
  v_questions jsonb;
begin
  if v_uid is null then raise exception 'authentication required' using errcode = '42501'; end if;
  select t.answered, t.points into v_answered, v_points from tlc_learning.knowledge_today(v_uid) t;
  v_left := greatest(0, 4 - v_answered);
  if v_left = 0 then
    return jsonb_build_object('questions', '[]'::jsonb, 'questionsLeft', 0, 'todayPoints', v_points);
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', s.id, 'concept', s.concept, 'rank', s.rank_index, 'prompt', s.prompt, 'points', s.points,
           'options', (select jsonb_agg(o order by random()) from unnest(s.options) as o),
           'review', s.is_review
         ) order by s.ord), '[]'::jsonb)
  into v_questions
  from (
    select q.id, q.concept, q.rank_index, q.prompt, q.options, q.points,
           (p.question_id is not null) as is_review,
           row_number() over (order by (p.question_id is null), q.rank_index desc, random()) as ord
    from tlc_learning.knowledge_questions q
    left join tlc_learning.knowledge_progress p on p.question_id = q.id and p.student_id = v_uid
    where q.active and q.rank_index <= v_rank and (p.question_id is null or p.due_at <= now())
  ) s
  where s.ord <= v_left;

  return jsonb_build_object('questions', v_questions, 'questionsLeft', v_left, 'todayPoints', v_points);
end;
$$;

create or replace function public.tlc_knowledge_answer(p_question uuid, p_choice text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  q tlc_learning.knowledge_questions;
  prog tlc_learning.knowledge_progress;
  v_eligible boolean;
  v_correct boolean;
  v_answered integer;
  v_points integer;
  v_award integer;
  v_box integer;
  v_days integer[] := array[1, 3, 7, 21, 60];
begin
  if v_uid is null then raise exception 'authentication required' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext(v_uid::text));

  select * into q from tlc_learning.knowledge_questions where id = p_question and active;
  if not found then raise exception 'question not found' using errcode = '22023'; end if;
  select * into prog from tlc_learning.knowledge_progress where student_id = v_uid and question_id = p_question;

  v_eligible := not found or prog.due_at <= now();
  v_correct := p_choice is not distinct from q.correct;
  select t.answered, t.points into v_answered, v_points from tlc_learning.knowledge_today(v_uid) t;
  v_award := case when v_correct and v_eligible and v_answered < 4 then q.points else 0 end;

  if v_eligible then
    if v_correct then
      v_box := case when prog.question_id is null then 0 else least(prog.box + 1, 4) end;
      insert into tlc_learning.knowledge_progress (student_id, question_id, box, due_at, last_answered_at)
      values (v_uid, p_question, v_box, now() + (v_days[v_box + 1] || ' days')::interval, now())
      on conflict (student_id, question_id) do update
        set box = excluded.box, due_at = excluded.due_at, last_answered_at = excluded.last_answered_at;
    else
      insert into tlc_learning.knowledge_progress (student_id, question_id, box, due_at, last_answered_at)
      values (v_uid, p_question, 0, now() + interval '1 hour', now())
      on conflict (student_id, question_id) do update
        set box = 0, due_at = excluded.due_at, last_answered_at = excluded.last_answered_at;
    end if;
    insert into tlc_learning.knowledge_log (student_id, question_id, correct, points)
    values (v_uid, p_question, v_correct, v_award);
  end if;

  return jsonb_build_object(
    'correct', v_correct,
    'correctAnswer', q.correct,
    'explanation', q.explanation,
    'points', v_award,
    'todayPoints', v_points + v_award,
    'totalPoints', (select coalesce(sum(l.points), 0) from tlc_learning.knowledge_log l where l.student_id = v_uid)
  );
end;
$$;

create or replace function public.tlc_knowledge_points()
returns integer
language sql stable security definer set search_path = ''
as $$
  select coalesce(sum(l.points), 0)::integer from tlc_learning.knowledge_log l where l.student_id = auth.uid();
$$;

revoke all on function tlc_learning.knowledge_today(uuid) from public, anon, authenticated;
revoke all on function public.tlc_knowledge_quiz(integer) from public, anon;
revoke all on function public.tlc_knowledge_answer(uuid, text) from public, anon;
revoke all on function public.tlc_knowledge_points() from public, anon;
grant execute on function public.tlc_knowledge_quiz(integer) to authenticated;
grant execute on function public.tlc_knowledge_answer(uuid, text) to authenticated;
grant execute on function public.tlc_knowledge_points() to authenticated;

insert into tlc_learning.knowledge_questions (concept, rank_index, prompt, options, correct, points) values
  ($q$Сборка по инструкции$q$, 0, $q$Рядом с деталью на шаге написано «2x». Что это значит?$q$, array[$q$Взять две такие детали$q$, $q$Повернуть деталь два раза$q$, $q$Это вторая деталь по счёту$q$, $q$Деталь можно не ставить$q$], $q$Взять две такие детали$q$, 1),
  ($q$Сборка по инструкции$q$, 0, $q$Узел готов, а одна деталь осталась лишней. Что делать?$q$, array[$q$Вернуться по шагам и найти пропуск$q$, $q$Вставить её куда-нибудь$q$, $q$Отложить и забыть$q$, $q$Разобрать весь узел$q$], $q$Вернуться по шагам и найти пропуск$q$, 2),
  ($q$Сборка по инструкции$q$, 0, $q$Мотор вставлен в порт B. Какой порт указать в программе?$q$, array[$q$B$q$, $q$A$q$, $q$Любой$q$, $q$Тот, что ближе$q$], $q$B$q$, 3),
  ($q$Мотор и движение$q$, 0, $q$Колесо сделало один оборот. Что оно проехало?$q$, array[$q$Длину своей окружности$q$, $q$Свой диаметр$q$, $q$Свою ширину$q$, $q$Ровно один метр$q$], $q$Длину своей окружности$q$, 1),
  ($q$Мотор и движение$q$, 0, $q$Робот едет прямо, но уходит влево. Какое колесо медленнее?$q$, array[$q$Левое$q$, $q$Правое$q$, $q$Оба одинаково$q$, $q$Колёса ни при чём$q$], $q$Левое$q$, 2),
  ($q$Мотор и движение$q$, 0, $q$Мотор повернулся на 720°. Сколько это оборотов?$q$, array[$q$2$q$, $q$1$q$, $q$4$q$, $q$720$q$], $q$2$q$, 3),
  ($q$Зубчатая передача$q$, 1, $q$Маленькая шестерёнка вращает большую. Что на выходе?$q$, array[$q$Скорость меньше, сила больше$q$, $q$Скорость больше, сила меньше$q$, $q$Скорость и сила не меняются$q$, $q$Скорость и сила больше$q$], $q$Скорость меньше, сила больше$q$, 1),
  ($q$Зубчатая передача$q$, 1, $q$Две сцепленные шестерёнки вращаются…$q$, array[$q$В разные стороны$q$, $q$В одну сторону$q$, $q$Зависит от размера$q$, $q$Одна стоит на месте$q$], $q$В разные стороны$q$, 2),
  ($q$Зубчатая передача$q$, 1, $q$Как сделать колесо быстрее мотора?$q$, array[$q$Ведущая шестерёнка больше ведомой$q$, $q$Ведущая меньше ведомой$q$, $q$Шестерёнки одного размера$q$, $q$Добавить ещё одно колесо$q$], $q$Ведущая шестерёнка больше ведомой$q$, 3),
  ($q$Колесо и ось$q$, 1, $q$Мотор делает один оборот. С каким колесом робот проедет дальше?$q$, array[$q$С большим$q$, $q$С маленьким$q$, $q$Одинаково$q$, $q$Зависит от мотора$q$], $q$С большим$q$, 1),
  ($q$Колесо и ось$q$, 1, $q$Нужно проехать по ковру и мелким камням. Что лучше?$q$, array[$q$Гусеницы или большие колёса$q$, $q$Маленькие гладкие колёса$q$, $q$Колёса без резины$q$, $q$Шарики вместо колёс$q$], $q$Гусеницы или большие колёса$q$, 2),
  ($q$Колесо и ось$q$, 1, $q$Чем омни-колесо отличается от обычного?$q$, array[$q$Может скользить вбок$q$, $q$Крутится быстрее$q$, $q$Не имеет оси$q$, $q$Работает только назад$q$], $q$Может скользить вбок$q$, 3),
  ($q$Рычаг и захват$q$, 2, $q$Где приложить силу к рычагу, чтобы нажать легче?$q$, array[$q$Дальше от оси$q$, $q$Ближе к оси$q$, $q$У самой оси$q$, $q$Неважно$q$], $q$Дальше от оси$q$, 2),
  ($q$Рычаг и захват$q$, 2, $q$Захват скользит по круглому предмету. Что поможет?$q$, array[$q$Резиновые накладки$q$, $q$Гладкие пальцы$q$, $q$Сильнее нажать мотор$q$, $q$Смазка$q$], $q$Резиновые накладки$q$, 3),
  ($q$Рычаг и захват$q$, 2, $q$Как остановить захват, когда он сжал предмет?$q$, array[$q$По нагрузке на мотор$q$, $q$Через 10 секунд$q$, $q$По цвету предмета$q$, $q$Вручную$q$], $q$По нагрузке на мотор$q$, 4),
  ($q$Подъём: лифт и подъёмник$q$, 2, $q$Как ножничный подъёмник поднимает платформу?$q$, array[$q$Звенья крестом раскладываются вверх$q$, $q$Платформа катится по рампе$q$, $q$Мотор тянет трос$q$, $q$Платформа надувается$q$], $q$Звенья крестом раскладываются вверх$q$, 2),
  ($q$Подъём: лифт и подъёмник$q$, 2, $q$Мотору тяжело поднять груз. Что поможет?$q$, array[$q$Понижающая передача$q$, $q$Повышающая передача$q$, $q$Колёса побольше$q$, $q$Убрать ось$q$], $q$Понижающая передача$q$, 3),
  ($q$Подъём: лифт и подъёмник$q$, 2, $q$Как лифт понимает, что доехал до этажа?$q$, array[$q$По градусам мотора или датчику$q$, $q$Слышит звонок$q$, $q$Видит свет лампы$q$, $q$Угадывает по времени$q$], $q$По градусам мотора или датчику$q$, 4),
  ($q$Датчик: расстояние и цвет$q$, 3, $q$Какой датчик отличит красный кубик от синего?$q$, array[$q$Датчик цвета$q$, $q$Датчик касания$q$, $q$Датчик расстояния$q$, $q$Гироскоп$q$], $q$Датчик цвета$q$, 2),
  ($q$Датчик: расстояние и цвет$q$, 3, $q$Что измеряет датчик расстояния?$q$, array[$q$Расстояние до предмета$q$, $q$Цвет предмета$q$, $q$Вес предмета$q$, $q$Скорость робота$q$], $q$Расстояние до предмета$q$, 3),
  ($q$Датчик: расстояние и цвет$q$, 3, $q$На солнце датчик цвета путает цвета. Почему?$q$, array[$q$Лишний свет искажает показания$q$, $q$Садится батарея$q$, $q$Датчик перегрелся$q$, $q$Нужен ещё один мотор$q$], $q$Лишний свет искажает показания$q$, 4),
  ($q$Условие «если»$q$, 3, $q$«Если расстояние меньше 10, остановиться». Что это?$q$, array[$q$Условие$q$, $q$Цикл$q$, $q$Переменная$q$, $q$Мотор$q$], $q$Условие$q$, 2),
  ($q$Условие «если»$q$, 3, $q$Условие в «если» не выполнилось. Что будет с действиями внутри?$q$, array[$q$Они пропустятся$q$, $q$Выполнятся один раз$q$, $q$Выполнятся дважды$q$, $q$Программа остановится$q$], $q$Они пропустятся$q$, 3),
  ($q$Условие «если»$q$, 3, $q$Для чего нужна ветка «иначе»?$q$, array[$q$Для действий, если условие не сработало$q$, $q$Для повтора действий$q$, $q$Для хранения числа$q$, $q$Для остановки программы$q$], $q$Для действий, если условие не сработало$q$, 4),
  ($q$Дифференциал и сложные передачи$q$, 4, $q$Зачем машине дифференциал?$q$, array[$q$Чтобы колёса на повороте крутились по-разному$q$, $q$Чтобы машина ехала быстрее$q$, $q$Чтобы колёса крутились одинаково$q$, $q$Чтобы двигатель меньше грелся$q$], $q$Чтобы колёса на повороте крутились по-разному$q$, 3),
  ($q$Дифференциал и сложные передачи$q$, 4, $q$На повороте какое колесо проходит меньший путь?$q$, array[$q$Внутреннее$q$, $q$Внешнее$q$, $q$Оба одинаково$q$, $q$Заднее$q$], $q$Внутреннее$q$, 4),
  ($q$Дифференциал и сложные передачи$q$, 4, $q$Две передачи подряд: 2 к 1 и 3 к 1. Что в итоге?$q$, array[$q$6 к 1$q$, $q$5 к 1$q$, $q$3 к 1$q$, $q$1 к 1$q$], $q$6 к 1$q$, 5),
  ($q$Цикл и повтор$q$, 4, $q$Конвейер должен работать, пока не нажата кнопка. Какой блок?$q$, array[$q$Повторять, пока не нажата кнопка$q$, $q$Повторить 10 раз$q$, $q$Выполнить один раз$q$, $q$Ждать секунду$q$], $q$Повторять, пока не нажата кнопка$q$, 3),
  ($q$Цикл и повтор$q$, 4, $q$Цикл «4 раза: вперёд, поворот на 90°». Что нарисует робот?$q$, array[$q$Квадрат$q$, $q$Круг$q$, $q$Треугольник$q$, $q$Прямую$q$], $q$Квадрат$q$, 4),
  ($q$Цикл и повтор$q$, 4, $q$Что делает бесконечный цикл?$q$, array[$q$Повторяет, пока программу не остановят$q$, $q$Выполняется один раз$q$, $q$Пропускает действия$q$, $q$Выключает робота$q$], $q$Повторяет, пока программу не остановят$q$, 5),
  ($q$Передача движения: кулачок и шатун$q$, 5, $q$Что делает кулачок?$q$, array[$q$Превращает вращение в толчки вперёд-назад$q$, $q$Увеличивает силу мотора$q$, $q$Измеряет угол$q$, $q$Хранит энергию$q$], $q$Превращает вращение в толчки вперёд-назад$q$, 3),
  ($q$Передача движения: кулачок и шатун$q$, 5, $q$Что соединяет шатун?$q$, array[$q$Диск и стержень, который ходит туда-сюда$q$, $q$Два мотора между собой$q$, $q$Датчик и хаб$q$, $q$Колесо и ось$q$], $q$Диск и стержень, который ходит туда-сюда$q$, 4),
  ($q$Передача движения: кулачок и шатун$q$, 5, $q$Зачем механизму ограничители хода?$q$, array[$q$Чтобы деталь не вышла за границы$q$, $q$Чтобы мотор крутился быстрее$q$, $q$Чтобы механизм был легче$q$, $q$Чтобы он не шумел$q$], $q$Чтобы деталь не вышла за границы$q$, 5),
  ($q$Переменная и счётчик$q$, 5, $q$Что такое переменная?$q$, array[$q$Имя, под которым хранится число$q$, $q$Один из датчиков$q$, $q$Мотор с номером$q$, $q$Кнопка на хабе$q$], $q$Имя, под которым хранится число$q$, 3),
  ($q$Переменная и счётчик$q$, 5, $q$Счётчик начали с 0 и прибавляли 1 за каждый предмет. Что после 5 предметов?$q$, array[$q$5$q$, $q$0$q$, $q$6$q$, $q$10$q$], $q$5$q$, 4),
  ($q$Переменная и счётчик$q$, 5, $q$Зачем сортировщику переменная?$q$, array[$q$Помнить, сколько предметов отсортировано$q$, $q$Включать мотор$q$, $q$Измерять цвет$q$, $q$Менять скорость$q$], $q$Помнить, сколько предметов отсортировано$q$, 5),
  ($q$Устойчивая конструкция и сила$q$, 6, $q$Как сделать кран устойчивее?$q$, array[$q$Понизить центр тяжести или добавить противовес$q$, $q$Поднять груз выше$q$, $q$Удлинить стрелу$q$, $q$Сузить основание$q$], $q$Понизить центр тяжести или добавить противовес$q$, 4),
  ($q$Устойчивая конструкция и сила$q$, 6, $q$Что делает катапульту мощнее?$q$, array[$q$Сильнее натянуть резинки$q$, $q$Ослабить резинки$q$, $q$Убрать рычаг$q$, $q$Сделать рычаг короче$q$], $q$Сильнее натянуть резинки$q$, 5),
  ($q$Устойчивая конструкция и сила$q$, 6, $q$Почему в конструкциях любят треугольники?$q$, array[$q$Треугольник не меняет форму под нагрузкой$q$, $q$Их проще красить$q$, $q$Они легче квадратов$q$, $q$Так принято$q$], $q$Треугольник не меняет форму под нагрузкой$q$, 6),
  ($q$Синхронность узлов$q$, 6, $q$Два мотора крутят одну ось. Как они должны работать?$q$, array[$q$Синхронно, с одной скоростью$q$, $q$Как получится$q$, $q$В разные стороны$q$, $q$По очереди$q$], $q$Синхронно, с одной скоростью$q$, 4),
  ($q$Синхронность узлов$q$, 6, $q$Как запустить два мотора синхронно?$q$, array[$q$Одним блоком с одной скоростью$q$, $q$Один после другого$q$, $q$Один быстрее$q$, $q$Только по очереди$q$], $q$Одним блоком с одной скоростью$q$, 5),
  ($q$Синхронность узлов$q$, 6, $q$Закрылки самолёта двигаются не синхронно. Что будет?$q$, array[$q$Самолёт накренится$q$, $q$Самолёт ускорится$q$, $q$Ничего не изменится$q$, $q$Самолёт не взлетит$q$], $q$Самолёт накренится$q$, 6),
  ($q$Свой проект: идея, сборка, программа$q$, 7, $q$С чего начать свой проект?$q$, array[$q$Решить, что робот должен делать$q$, $q$Собрать самую сложную часть$q$, $q$Написать всю программу$q$, $q$Выбрать цвет деталей$q$], $q$Решить, что робот должен делать$q$, 4),
  ($q$Свой проект: идея, сборка, программа$q$, 7, $q$Робот не справляется. Что делать в первую очередь?$q$, array[$q$Найти одну причину и менять по одному$q$, $q$Поменять всё сразу$q$, $q$Разобрать робота до конца$q$, $q$Начать заново$q$], $q$Найти одну причину и менять по одному$q$, 5),
  ($q$Свой проект: идея, сборка, программа$q$, 7, $q$Зачем запускать робота много раз подряд?$q$, array[$q$Убедиться, что работает стабильно$q$, $q$Разрядить батарею$q$, $q$Ускорить его$q$, $q$Показать всем$q$], $q$Убедиться, что работает стабильно$q$, 6);

commit;
