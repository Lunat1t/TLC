-- Знание: тест в начале урока с интервальным повторением.
-- Вопросы лежат в базе, правильный ответ клиенту не отдаётся: он проверяется функцией tlc_knowledge_answer.
-- Вопрос показывается ученику, пока он новый или пришёл срок повторения (1, 3, 7, 21, 60 дней).
-- Правильный ответ даёт 1 очко «Знания», не больше 4 за сутки (по времени Алматы). Ошибка возвращает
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
  points integer not null default 0 check (points between 0 and 1)
);
create index if not exists knowledge_log_student_time on tlc_learning.knowledge_log (student_id, answered_at);

alter table tlc_learning.knowledge_questions enable row level security;
alter table tlc_learning.knowledge_progress enable row level security;
alter table tlc_learning.knowledge_log enable row level security;
revoke all on tlc_learning.knowledge_questions, tlc_learning.knowledge_progress, tlc_learning.knowledge_log from anon, authenticated;

-- Очки «Знания» за сегодняшние сутки по времени Алматы.
create or replace function tlc_learning.knowledge_points_today(p_student uuid)
returns integer
language sql stable security definer set search_path = ''
as $$
  select coalesce(sum(l.points), 0)::integer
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
  v_today integer;
  v_left integer;
  v_questions jsonb;
begin
  if v_uid is null then raise exception 'authentication required' using errcode = '42501'; end if;
  v_today := tlc_learning.knowledge_points_today(v_uid);
  v_left := greatest(0, 4 - v_today);
  if v_left = 0 then
    return jsonb_build_object('questions', '[]'::jsonb, 'pointsLeft', 0, 'todayPoints', v_today);
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', s.id, 'concept', s.concept, 'rank', s.rank_index, 'prompt', s.prompt,
           'options', (select jsonb_agg(o order by random()) from unnest(s.options) as o),
           'review', s.is_review
         ) order by s.ord), '[]'::jsonb)
  into v_questions
  from (
    select q.id, q.concept, q.rank_index, q.prompt, q.options,
           (p.question_id is not null) as is_review,
           row_number() over (order by (p.question_id is null), q.rank_index desc, random()) as ord
    from tlc_learning.knowledge_questions q
    left join tlc_learning.knowledge_progress p on p.question_id = q.id and p.student_id = v_uid
    where q.active and q.rank_index <= v_rank and (p.question_id is null or p.due_at <= now())
  ) s
  where s.ord <= v_left;

  return jsonb_build_object('questions', v_questions, 'pointsLeft', v_left, 'todayPoints', v_today);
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
  v_today integer;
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
  v_today := tlc_learning.knowledge_points_today(v_uid);
  v_award := case when v_correct and v_eligible and v_today < 4 then 1 else 0 end;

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
    'todayPoints', v_today + v_award,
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

revoke all on function tlc_learning.knowledge_points_today(uuid) from public, anon, authenticated;
revoke all on function public.tlc_knowledge_quiz(integer) from public, anon;
revoke all on function public.tlc_knowledge_answer(uuid, text) from public, anon;
revoke all on function public.tlc_knowledge_points() from public, anon;
grant execute on function public.tlc_knowledge_quiz(integer) to authenticated;
grant execute on function public.tlc_knowledge_answer(uuid, text) to authenticated;
grant execute on function public.tlc_knowledge_points() to authenticated;

insert into tlc_learning.knowledge_questions (concept, rank_index, prompt, options, correct) values
  ($q$Сборка по инструкции$q$, 0, $q$На шаге инструкции рядом с деталью написано «2x». Что это значит?$q$, array[$q$Нужно взять две такие детали$q$, $q$Деталь нужно повернуть два раза$q$, $q$Это вторая деталь по счёту$q$, $q$Деталь можно не ставить$q$], $q$Нужно взять две такие детали$q$),
  ($q$Сборка по инструкции$q$, 0, $q$Ты закончил узел, а в руках осталась лишняя деталь. Что лучше сделать?$q$, array[$q$Вернуться по шагам и найти, где она пропущена$q$, $q$Спрятать её внутрь робота$q$, $q$Выбросить$q$, $q$Приклеить сверху$q$], $q$Вернуться по шагам и найти, где она пропущена$q$),
  ($q$Сборка по инструкции$q$, 0, $q$Почему порт мотора в программе должен совпадать с портом, куда вставлен провод?$q$, array[$q$Иначе команда пойдёт другому устройству или никуда$q$, $q$Чтобы провод был короче$q$, $q$Для красоты$q$, $q$Это не обязательно$q$], $q$Иначе команда пойдёт другому устройству или никуда$q$),
  ($q$Мотор и движение$q$, 0, $q$Колесо сделало ровно один оборот. Сколько оно проедет?$q$, array[$q$Столько, какова длина его окружности$q$, $q$Столько, каков его диаметр$q$, $q$Ровно один метр$q$, $q$Зависит от цвета колеса$q$], $q$Столько, какова длина его окружности$q$),
  ($q$Мотор и движение$q$, 0, $q$Робот должен ехать прямо, но всё время уходит влево. Какое колесо, скорее всего, крутится медленнее?$q$, array[$q$Левое$q$, $q$Правое$q$, $q$Оба одинаково$q$, $q$Ни одно$q$], $q$Левое$q$),
  ($q$Мотор и движение$q$, 0, $q$Мотор повернулся на 720 градусов. Сколько это оборотов?$q$, array[$q$2$q$, $q$1$q$, $q$4$q$, $q$720$q$], $q$2$q$),
  ($q$Зубчатая передача$q$, 1, $q$Маленькая шестерёнка вращает большую. Что на выходе?$q$, array[$q$Скорость меньше, сила больше$q$, $q$Скорость больше, сила меньше$q$, $q$Всё то же самое$q$, $q$Сила и скорость больше$q$], $q$Скорость меньше, сила больше$q$),
  ($q$Зубчатая передача$q$, 1, $q$Две сцепленные шестерёнки вращаются…$q$, array[$q$В противоположные стороны$q$, $q$В одну сторону$q$, $q$Одна стоит$q$, $q$Зависит от цвета$q$], $q$В противоположные стороны$q$),
  ($q$Зубчатая передача$q$, 1, $q$Чтобы колесо крутилось быстрее мотора, ведущая шестерёнка должна быть…$q$, array[$q$Больше ведомой$q$, $q$Меньше ведомой$q$, $q$Такая же и красная$q$, $q$Без зубьев$q$], $q$Больше ведомой$q$),
  ($q$Колесо и ось$q$, 1, $q$Колёса побольше при том же обороте мотора…$q$, array[$q$Проедут дальше$q$, $q$Проедут меньше$q$, $q$Не поедут$q$, $q$Остановятся$q$], $q$Проедут дальше$q$),
  ($q$Колесо и ось$q$, 1, $q$Что лучше для неровной поверхности?$q$, array[$q$Гусеницы или большие колёса$q$, $q$Маленькие гладкие колёса$q$, $q$Колёса без оси$q$, $q$Шарики$q$], $q$Гусеницы или большие колёса$q$),
  ($q$Колесо и ось$q$, 1, $q$Чем омни-колесо отличается от обычного?$q$, array[$q$Может свободно скользить вбок$q$, $q$Не крутится$q$, $q$Крутится только назад$q$, $q$Работает только по воде$q$], $q$Может свободно скользить вбок$q$),
  ($q$Рычаг и захват$q$, 2, $q$Чем дальше от оси сила на рычаге, тем…$q$, array[$q$Меньше силы нужно$q$, $q$Больше силы нужно$q$, $q$Сила не меняется$q$, $q$Рычаг не работает$q$], $q$Меньше силы нужно$q$),
  ($q$Рычаг и захват$q$, 2, $q$Как сделать захват надёжнее для круглого предмета?$q$, array[$q$Добавить резиновые накладки$q$, $q$Сделать пальцы гладкими$q$, $q$Убрать мотор$q$, $q$Разжать сильнее$q$], $q$Добавить резиновые накладки$q$),
  ($q$Рычаг и захват$q$, 2, $q$Захват должен остановиться, когда сжал предмет. Как?$q$, array[$q$Остановить по нагрузке или упору$q$, $q$Крутить мотор вечно$q$, $q$Отключить питание$q$, $q$Нажать на экран$q$], $q$Остановить по нагрузке или упору$q$),
  ($q$Подъём: лифт и подъёмник$q$, 2, $q$Почему ножничный подъёмник поднимает платформу вертикально?$q$, array[$q$Звенья складываются и раскладываются как ножницы$q$, $q$Он летит$q$, $q$У него есть крылья$q$, $q$Он катится$q$], $q$Звенья складываются и раскладываются как ножницы$q$),
  ($q$Подъём: лифт и подъёмник$q$, 2, $q$Мотору тяжело поднять груз. Что поможет?$q$, array[$q$Понижающая передача$q$, $q$Повышающая передача$q$, $q$Убрать ось$q$, $q$Лёгкий свет$q$], $q$Понижающая передача$q$),
  ($q$Подъём: лифт и подъёмник$q$, 2, $q$Как лифт «знает», что дошёл до нужного этажа?$q$, array[$q$Считает градусы мотора или читает датчик$q$, $q$Угадывает$q$, $q$По звуку$q$, $q$Никак$q$], $q$Считает градусы мотора или читает датчик$q$),
  ($q$Датчик: расстояние и цвет$q$, 3, $q$Какой датчик отличит красный кубик от синего?$q$, array[$q$Датчик цвета$q$, $q$Датчик касания$q$, $q$Гироскоп$q$, $q$Датчик вращения$q$], $q$Датчик цвета$q$),
  ($q$Датчик: расстояние и цвет$q$, 3, $q$Датчик расстояния измеряет…$q$, array[$q$Расстояние до предмета перед ним$q$, $q$Температуру$q$, $q$Скорость ветра$q$, $q$Вес предмета$q$], $q$Расстояние до предмета перед ним$q$),
  ($q$Датчик: расстояние и цвет$q$, 3, $q$Датчик цвета на ярком солнце ошибается. Почему?$q$, array[$q$Посторонний свет мешает$q$, $q$Кончилась батарея$q$, $q$Нет мотора$q$, $q$Слишком много деталей$q$], $q$Посторонний свет мешает$q$),
  ($q$Условие «если»$q$, 3, $q$«Если расстояние меньше 10, остановиться». Это…$q$, array[$q$Условие$q$, $q$Цикл$q$, $q$Переменная$q$, $q$Мотор$q$], $q$Условие$q$),
  ($q$Условие «если»$q$, 3, $q$Что будет, если условие в «если» никогда не выполняется?$q$, array[$q$Действия внутри «если» не выполнятся$q$, $q$Они выполнятся один раз$q$, $q$Программа сломается$q$, $q$Робот выключится$q$], $q$Действия внутри «если» не выполнятся$q$),
  ($q$Условие «если»$q$, 3, $q$Когда нужна ветка «иначе»?$q$, array[$q$Когда есть действие на случай, если условие не выполнено$q$, $q$Когда нужно повторить$q$, $q$Когда надо сохранить число$q$, $q$Никогда$q$], $q$Когда есть действие на случай, если условие не выполнено$q$),
  ($q$Дифференциал и сложные передачи$q$, 4, $q$Зачем машине дифференциал?$q$, array[$q$Чтобы колёса вращались с разной скоростью на повороте$q$, $q$Чтобы ехать быстрее$q$, $q$Чтобы горели фары$q$, $q$Чтобы звучал сигнал$q$], $q$Чтобы колёса вращались с разной скоростью на повороте$q$),
  ($q$Дифференциал и сложные передачи$q$, 4, $q$Какое колесо на повороте проходит меньший путь?$q$, array[$q$Внутреннее$q$, $q$Внешнее$q$, $q$Оба одинаково$q$, $q$Ни одно$q$], $q$Внутреннее$q$),
  ($q$Дифференциал и сложные передачи$q$, 4, $q$Несколько пар шестерёнок подряд. Что с общим передаточным числом?$q$, array[$q$Передаточные числа перемножаются$q$, $q$Складываются$q$, $q$Не меняется$q$, $q$Всегда равно 1$q$], $q$Передаточные числа перемножаются$q$),
  ($q$Цикл и повтор$q$, 4, $q$Конвейер должен работать, пока не нажата кнопка. Какой блок нужен?$q$, array[$q$Повторять до нажатия$q$, $q$Один раз$q$, $q$Если$q$, $q$Переменная$q$], $q$Повторять до нажатия$q$),
  ($q$Цикл и повтор$q$, 4, $q$Цикл «4 раза: вперёд и поворот на 90°» нарисует…$q$, array[$q$Квадрат$q$, $q$Круг$q$, $q$Треугольник$q$, $q$Линию$q$], $q$Квадрат$q$),
  ($q$Цикл и повтор$q$, 4, $q$Бесконечный цикл…$q$, array[$q$Повторяется, пока программу не остановят$q$, $q$Выполняется один раз$q$, $q$Не запускается$q$, $q$Выключает робота$q$], $q$Повторяется, пока программу не остановят$q$),
  ($q$Передача движения: кулачок и шатун$q$, 5, $q$Что делает кулачок?$q$, array[$q$Превращает вращение в движение вперёд-назад$q$, $q$Измеряет цвет$q$, $q$Подаёт питание$q$, $q$Меняет цвет$q$], $q$Превращает вращение в движение вперёд-назад$q$),
  ($q$Передача движения: кулачок и шатун$q$, 5, $q$Шатун соединяет…$q$, array[$q$Вращающийся диск и стержень, движущийся вперёд-назад$q$, $q$Два датчика$q$, $q$Колесо и батарею$q$, $q$Экран и мотор$q$], $q$Вращающийся диск и стержень, движущийся вперёд-назад$q$),
  ($q$Передача движения: кулачок и шатун$q$, 5, $q$Зачем механизму ограничители хода?$q$, array[$q$Чтобы деталь не вышла за пределы и не сломалась$q$, $q$Для красоты$q$, $q$Чтобы было тяжелее$q$, $q$Не нужны$q$], $q$Чтобы деталь не вышла за пределы и не сломалась$q$),
  ($q$Переменная и счётчик$q$, 5, $q$Переменная — это…$q$, array[$q$Имя, под которым хранится число$q$, $q$Датчик$q$, $q$Колесо$q$, $q$Кнопка$q$], $q$Имя, под которым хранится число$q$),
  ($q$Переменная и счётчик$q$, 5, $q$Счётчик начали с 0 и прибавляли 1 за каждый предмет. После 5 предметов он…$q$, array[$q$Равен 5$q$, $q$Равен 0$q$, $q$Равен 10$q$, $q$Равен 1$q$], $q$Равен 5$q$),
  ($q$Переменная и счётчик$q$, 5, $q$Зачем сортировщику переменная?$q$, array[$q$Помнить, сколько предметов уже отсортировано$q$, $q$Включать свет$q$, $q$Менять колёса$q$, $q$Охлаждать мотор$q$], $q$Помнить, сколько предметов уже отсортировано$q$),
  ($q$Устойчивая конструкция и сила$q$, 6, $q$Чтобы кран не опрокидывался, нужно…$q$, array[$q$Опустить центр тяжести или добавить противовес$q$, $q$Поднять груз выше$q$, $q$Убрать основание$q$, $q$Сделать стрелу длиннее$q$], $q$Опустить центр тяжести или добавить противовес$q$),
  ($q$Устойчивая конструкция и сила$q$, 6, $q$Что делает катапульту мощнее?$q$, array[$q$Больше натяжение резинок и длиннее рычаг$q$, $q$Меньше натяжение$q$, $q$Убрать рычаг$q$, $q$Тяжёлый груз без резинки$q$], $q$Больше натяжение резинок и длиннее рычаг$q$),
  ($q$Устойчивая конструкция и сила$q$, 6, $q$Почему в конструкциях делают треугольные фермы?$q$, array[$q$Треугольник не меняет форму под нагрузкой$q$, $q$Так красивее$q$, $q$Так легче купить$q$, $q$Нет причины$q$], $q$Треугольник не меняет форму под нагрузкой$q$),
  ($q$Синхронность узлов$q$, 6, $q$Два мотора на одной оси должны крутиться…$q$, array[$q$Согласованно, с одной скоростью$q$, $q$Как получится$q$, $q$В разные стороны$q$, $q$По очереди$q$], $q$Согласованно, с одной скоростью$q$),
  ($q$Синхронность узлов$q$, 6, $q$Что поможет двум моторам работать синхронно?$q$, array[$q$Запускать их одним блоком с одной скоростью$q$, $q$Запускать в разное время$q$, $q$Менять провода$q$, $q$Выключить один$q$], $q$Запускать их одним блоком с одной скоростью$q$),
  ($q$Синхронность узлов$q$, 6, $q$Закрылки самолёта двигаются не синхронно. Что случится?$q$, array[$q$Самолёт накренится$q$, $q$Взлетит быстрее$q$, $q$Ничего$q$, $q$Сменится цвет$q$], $q$Самолёт накренится$q$),
  ($q$Свой проект: идея, сборка, программа$q$, 7, $q$С чего лучше начать свой проект?$q$, array[$q$Сформулировать, что робот должен делать$q$, $q$Собрать самое сложное$q$, $q$Написать всю программу$q$, $q$Выбрать цвет$q$], $q$Сформулировать, что робот должен делать$q$),
  ($q$Свой проект: идея, сборка, программа$q$, 7, $q$Робот не справляется. Что сделать в первую очередь?$q$, array[$q$Найти одну причину и менять по одному$q$, $q$Поменять всё сразу$q$, $q$Разобрать до конца$q$, $q$Сдаться$q$], $q$Найти одну причину и менять по одному$q$),
  ($q$Свой проект: идея, сборка, программа$q$, 7, $q$Зачем запускать робота много раз?$q$, array[$q$Проверить, что он работает стабильно$q$, $q$Для скорости$q$, $q$Разрядить батарею$q$, $q$Незачем$q$], $q$Проверить, что он работает стабильно$q$);

commit;
