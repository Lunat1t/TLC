-- Банк «Знания»: по 10 вопросов на каждый ранг и рисунки-подсказки.
-- `visual` — короткое описание рисунка ({"kind":"gears","a":8,"b":24}), картинку рисует сайт (src/lib/knowledge-visual.ts).
-- Прежние 45 вопросов остаются (id и ответы учеников целы), текст у них переписан проще для детей,
-- рисунки ставятся по прежнему тексту, 35 новых добавляются.
-- Выполняется один раз: повторный запуск добавил бы вопросы второй раз.
begin;

alter table tlc_learning.knowledge_questions add column if not exists visual jsonb;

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
           'id', s.id, 'concept', s.concept, 'rank', s.rank_index, 'prompt', s.prompt, 'points', s.points, 'visual', s.visual,
           'options', (select jsonb_agg(o order by random()) from unnest(s.options) as o),
           'review', s.is_review
         ) order by s.ord), '[]'::jsonb)
  into v_questions
  from (
    select q.id, q.concept, q.rank_index, q.prompt, q.options, q.points, q.visual,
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

update tlc_learning.knowledge_questions set prompt = $q$Рядом с деталью написано «2x». Что это значит?$q$, options = array[$q$Нужно взять 2 такие детали$q$, $q$Деталь надо повернуть 2 раза$q$, $q$Это вторая деталь$q$], correct = $q$Нужно взять 2 такие детали$q$, visual = null where prompt = $q$Рядом с деталью на шаге написано «2x». Что это значит?$q$ and rank_index = 0;
update tlc_learning.knowledge_questions set prompt = $q$Робот собран, а одна деталь лишняя. Что делать?$q$, options = array[$q$Найти, где её пропустили$q$, $q$Спрятать внутрь робота$q$, $q$Выбросить$q$], correct = $q$Найти, где её пропустили$q$, visual = null where prompt = $q$Узел готов, а одна деталь осталась лишней. Что делать?$q$ and rank_index = 0;
update tlc_learning.knowledge_questions set prompt = $q$Мотор подключён к порту B. Какую букву выбрать в программе?$q$, options = array[$q$B$q$, $q$A$q$, $q$Любую$q$], correct = $q$B$q$, visual = null where prompt = $q$Мотор вставлен в порт B. Какой порт указать в программе?$q$ and rank_index = 0;
update tlc_learning.knowledge_questions set prompt = $q$Колесо повернулось один раз. Сколько оно проехало?$q$, options = array[$q$Длину своего обода$q$, $q$Ширину колеса$q$, $q$Ровно метр$q$], correct = $q$Длину своего обода$q$, visual = $q${"kind": "wheel", "size": 2}$q$::jsonb where prompt = $q$Колесо сделало один оборот. Что оно проехало?$q$ and rank_index = 0;
update tlc_learning.knowledge_questions set prompt = $q$Робот хочет ехать прямо, но уходит влево. Какое колесо медленнее?$q$, options = array[$q$Левое$q$, $q$Правое$q$, $q$Оба одинаково$q$], correct = $q$Левое$q$, visual = $q${"kind": "curve", "to": "left"}$q$::jsonb where prompt = $q$Робот едет прямо, но уходит влево. Какое колесо медленнее?$q$ and rank_index = 0;
update tlc_learning.knowledge_questions set prompt = $q$Один полный оборот — это 360°. Мотор повернулся на 720°. Сколько это оборотов?$q$, options = array[$q$2$q$, $q$1$q$, $q$4$q$], correct = $q$2$q$, visual = null where prompt = $q$Мотор повернулся на 720°. Сколько это оборотов?$q$ and rank_index = 0;
update tlc_learning.knowledge_questions set prompt = $q$Маленькая шестерёнка крутит большую. Что получится?$q$, options = array[$q$Медленнее, но сильнее$q$, $q$Быстрее, но слабее$q$, $q$Так же$q$], correct = $q$Медленнее, но сильнее$q$, visual = $q${"kind": "gears", "a": 8, "b": 24}$q$::jsonb where prompt = $q$Маленькая шестерёнка вращает большую. Что на выходе?$q$ and rank_index = 1;
update tlc_learning.knowledge_questions set prompt = $q$Две шестерёнки зацепились. Как они крутятся?$q$, options = array[$q$В разные стороны$q$, $q$В одну сторону$q$, $q$Одна стоит$q$], correct = $q$В разные стороны$q$, visual = $q${"kind": "gearChain", "count": 2}$q$::jsonb where prompt = $q$Две сцепленные шестерёнки вращаются…$q$ and rank_index = 1;
update tlc_learning.knowledge_questions set prompt = $q$Как сделать колесо быстрее мотора?$q$, options = array[$q$Ведущая шестерёнка больше$q$, $q$Ведущая шестерёнка меньше$q$, $q$Шестерёнки одинаковые$q$], correct = $q$Ведущая шестерёнка больше$q$, visual = null where prompt = $q$Как сделать колесо быстрее мотора?$q$ and rank_index = 1;
update tlc_learning.knowledge_questions set prompt = $q$Мотор сделал один оборот. С каким колесом робот проедет дальше?$q$, options = array[$q$С большим$q$, $q$С маленьким$q$, $q$Одинаково$q$], correct = $q$С большим$q$, visual = null where prompt = $q$Мотор делает один оборот. С каким колесом робот проедет дальше?$q$ and rank_index = 1;
update tlc_learning.knowledge_questions set prompt = $q$Робот едет по ковру и камушкам. Что лучше?$q$, options = array[$q$Гусеницы или большие колёса$q$, $q$Маленькие гладкие колёса$q$, $q$Шарики вместо колёс$q$], correct = $q$Гусеницы или большие колёса$q$, visual = null where prompt = $q$Нужно проехать по ковру и мелким камням. Что лучше?$q$ and rank_index = 1;
update tlc_learning.knowledge_questions set prompt = $q$Чем особенное омни-колесо?$q$, options = array[$q$Может ехать вбок$q$, $q$Крутится быстрее$q$, $q$Не имеет оси$q$], correct = $q$Может ехать вбок$q$, visual = null where prompt = $q$Чем омни-колесо отличается от обычного?$q$ and rank_index = 1;
update tlc_learning.knowledge_questions set prompt = $q$Где надавить на рычаг, чтобы было легче?$q$, options = array[$q$Подальше от опоры$q$, $q$Поближе к опоре$q$, $q$У самой опоры$q$], correct = $q$Подальше от опоры$q$, visual = $q${"kind": "lever", "left": 10, "right": 20, "weight": 1}$q$::jsonb where prompt = $q$Где приложить силу к рычагу, чтобы нажать легче?$q$ and rank_index = 2;
update tlc_learning.knowledge_questions set prompt = $q$Захват скользит по мячику. Что поможет?$q$, options = array[$q$Резинки на пальцах$q$, $q$Гладкие пальцы$q$, $q$Смазка$q$], correct = $q$Резинки на пальцах$q$, visual = null where prompt = $q$Захват скользит по круглому предмету. Что поможет?$q$ and rank_index = 2;
update tlc_learning.knowledge_questions set prompt = $q$Как захвату понять, что мячик уже зажат?$q$, options = array[$q$Мотору становится тяжело$q$, $q$Прошло 10 секунд$q$, $q$Мячик позеленел$q$], correct = $q$Мотору становится тяжело$q$, visual = null where prompt = $q$Как остановить захват, когда он сжал предмет?$q$ and rank_index = 2;
update tlc_learning.knowledge_questions set prompt = $q$Как поднимается ножничный подъёмник?$q$, options = array[$q$Звенья раскрываются крестом$q$, $q$Платформа катится по горке$q$, $q$Платформа надувается$q$], correct = $q$Звенья раскрываются крестом$q$, visual = null where prompt = $q$Как ножничный подъёмник поднимает платформу?$q$ and rank_index = 2;
update tlc_learning.knowledge_questions set prompt = $q$Мотору тяжело поднять груз. Что поможет?$q$, options = array[$q$Понижающая передача$q$, $q$Повышающая передача$q$, $q$Колёса побольше$q$], correct = $q$Понижающая передача$q$, visual = null where prompt = $q$Мотору тяжело поднять груз. Что поможет?$q$ and rank_index = 2;
update tlc_learning.knowledge_questions set prompt = $q$Как лифт узнаёт, что доехал до этажа?$q$, options = array[$q$Считает повороты мотора$q$, $q$Слышит звонок$q$, $q$Просто угадывает$q$], correct = $q$Считает повороты мотора$q$, visual = null where prompt = $q$Как лифт понимает, что доехал до этажа?$q$ and rank_index = 2;
update tlc_learning.knowledge_questions set prompt = $q$Чем узнать, красный кубик или синий?$q$, options = array[$q$Датчиком цвета$q$, $q$Датчиком касания$q$, $q$Датчиком расстояния$q$], correct = $q$Датчиком цвета$q$, visual = null where prompt = $q$Какой датчик отличит красный кубик от синего?$q$ and rank_index = 3;
update tlc_learning.knowledge_questions set prompt = $q$Что умеет датчик расстояния?$q$, options = array[$q$Узнаёт, как далеко предмет$q$, $q$Узнаёт цвет$q$, $q$Взвешивает предмет$q$], correct = $q$Узнаёт, как далеко предмет$q$, visual = null where prompt = $q$Что измеряет датчик расстояния?$q$ and rank_index = 3;
update tlc_learning.knowledge_questions set prompt = $q$На ярком солнце датчик цвета ошибается. Почему?$q$, options = array[$q$Мешает посторонний свет$q$, $q$Села батарея$q$, $q$Нужен ещё мотор$q$], correct = $q$Мешает посторонний свет$q$, visual = null where prompt = $q$На солнце датчик цвета путает цвета. Почему?$q$ and rank_index = 3;
update tlc_learning.knowledge_questions set prompt = $q$«Если до стены меньше 10 см, остановиться». Как это называется?$q$, options = array[$q$Условие$q$, $q$Цикл$q$, $q$Переменная$q$], correct = $q$Условие$q$, visual = $q${"kind": "blocks", "lines": ["если расстояние < 10", "  остановиться"]}$q$::jsonb where prompt = $q$«Если расстояние меньше 10, остановиться». Что это?$q$ and rank_index = 3;
update tlc_learning.knowledge_questions set prompt = $q$Условие «если» не сработало. Что будет с действиями внутри?$q$, options = array[$q$Они пропустятся$q$, $q$Выполнятся один раз$q$, $q$Робот выключится$q$], correct = $q$Они пропустятся$q$, visual = null where prompt = $q$Условие в «если» не выполнилось. Что будет с действиями внутри?$q$ and rank_index = 3;
update tlc_learning.knowledge_questions set prompt = $q$Для чего нужно «иначе»?$q$, options = array[$q$Для случая, когда «если» не сработало$q$, $q$Чтобы повторить действие$q$, $q$Чтобы выключить робота$q$], correct = $q$Для случая, когда «если» не сработало$q$, visual = null where prompt = $q$Для чего нужна ветка «иначе»?$q$ and rank_index = 3;
update tlc_learning.knowledge_questions set prompt = $q$Зачем машине дифференциал?$q$, options = array[$q$Чтобы колёса на повороте крутились по-разному$q$, $q$Чтобы ехать быстрее$q$, $q$Чтобы светили фары$q$], correct = $q$Чтобы колёса на повороте крутились по-разному$q$, visual = null where prompt = $q$Зачем машине дифференциал?$q$ and rank_index = 4;
update tlc_learning.knowledge_questions set prompt = $q$Машина поворачивает. Какое колесо проходит меньше?$q$, options = array[$q$Внутреннее$q$, $q$Внешнее$q$, $q$Одинаково$q$], correct = $q$Внутреннее$q$, visual = null where prompt = $q$На повороте какое колесо проходит меньший путь?$q$ and rank_index = 4;
update tlc_learning.knowledge_questions set prompt = $q$Две передачи подряд: 2 к 1 и 3 к 1. Что в итоге?$q$, options = array[$q$6 к 1$q$, $q$5 к 1$q$, $q$3 к 1$q$], correct = $q$6 к 1$q$, visual = null where prompt = $q$Две передачи подряд: 2 к 1 и 3 к 1. Что в итоге?$q$ and rank_index = 4;
update tlc_learning.knowledge_questions set prompt = $q$Конвейер крутится, пока не нажмут кнопку. Какой блок нужен?$q$, options = array[$q$Повторять, пока не нажата кнопка$q$, $q$Повторить 10 раз$q$, $q$Выполнить один раз$q$], correct = $q$Повторять, пока не нажата кнопка$q$, visual = null where prompt = $q$Конвейер должен работать, пока не нажата кнопка. Какой блок?$q$ and rank_index = 4;
update tlc_learning.knowledge_questions set prompt = $q$Робот 4 раза едет вперёд и поворачивает на 90°. Что он нарисует?$q$, options = array[$q$Квадрат$q$, $q$Круг$q$, $q$Треугольник$q$], correct = $q$Квадрат$q$, visual = $q${"kind": "blocks", "lines": ["повторить 4 раза", "  вперёд", "  поворот 90°"]}$q$::jsonb where prompt = $q$Цикл «4 раза: вперёд, поворот на 90°». Что нарисует робот?$q$ and rank_index = 4;
update tlc_learning.knowledge_questions set prompt = $q$Что делает бесконечный цикл?$q$, options = array[$q$Повторяет, пока не остановят$q$, $q$Выполняется один раз$q$, $q$Выключает робота$q$], correct = $q$Повторяет, пока не остановят$q$, visual = null where prompt = $q$Что делает бесконечный цикл?$q$ and rank_index = 4;
update tlc_learning.knowledge_questions set prompt = $q$Что делает кулачок?$q$, options = array[$q$Превращает кручение в толчки$q$, $q$Увеличивает силу мотора$q$, $q$Измеряет угол$q$], correct = $q$Превращает кручение в толчки$q$, visual = $q${"kind": "cam"}$q$::jsonb where prompt = $q$Что делает кулачок?$q$ and rank_index = 5;
update tlc_learning.knowledge_questions set prompt = $q$Что соединяет шатун?$q$, options = array[$q$Диск и стержень, который ходит туда-сюда$q$, $q$Два мотора$q$, $q$Датчик и хаб$q$], correct = $q$Диск и стержень, который ходит туда-сюда$q$, visual = $q${"kind": "crank"}$q$::jsonb where prompt = $q$Что соединяет шатун?$q$ and rank_index = 5;
update tlc_learning.knowledge_questions set prompt = $q$Зачем нужны ограничители хода?$q$, options = array[$q$Чтобы деталь не выехала за край$q$, $q$Чтобы мотор крутился быстрее$q$, $q$Чтобы было тише$q$], correct = $q$Чтобы деталь не выехала за край$q$, visual = null where prompt = $q$Зачем механизму ограничители хода?$q$ and rank_index = 5;
update tlc_learning.knowledge_questions set prompt = $q$Что такое переменная?$q$, options = array[$q$Коробочка с именем, в ней лежит число$q$, $q$Один из датчиков$q$, $q$Кнопка на хабе$q$], correct = $q$Коробочка с именем, в ней лежит число$q$, visual = null where prompt = $q$Что такое переменная?$q$ and rank_index = 5;
update tlc_learning.knowledge_questions set prompt = $q$Счётчик был 0. За каждый предмет прибавляем 1. Что будет после 5 предметов?$q$, options = array[$q$5$q$, $q$0$q$, $q$6$q$], correct = $q$5$q$, visual = $q${"kind": "blocks", "lines": ["счётчик = 0", "повторить 5 раз", "  счётчик + 1"]}$q$::jsonb where prompt = $q$Счётчик начали с 0 и прибавляли 1 за каждый предмет. Что после 5 предметов?$q$ and rank_index = 5;
update tlc_learning.knowledge_questions set prompt = $q$Зачем сортировщику счётчик?$q$, options = array[$q$Помнить, сколько предметов уже разложено$q$, $q$Включать мотор$q$, $q$Измерять цвет$q$], correct = $q$Помнить, сколько предметов уже разложено$q$, visual = null where prompt = $q$Зачем сортировщику переменная?$q$ and rank_index = 5;
update tlc_learning.knowledge_questions set prompt = $q$Как сделать кран устойчивее?$q$, options = array[$q$Ниже центр тяжести или противовес$q$, $q$Выше поднять груз$q$, $q$Длиннее сделать стрелу$q$], correct = $q$Ниже центр тяжести или противовес$q$, visual = $q${"kind": "crane"}$q$::jsonb where prompt = $q$Как сделать кран устойчивее?$q$ and rank_index = 6;
update tlc_learning.knowledge_questions set prompt = $q$Что сделает катапульту сильнее?$q$, options = array[$q$Сильнее натянуть резинки$q$, $q$Ослабить резинки$q$, $q$Убрать рычаг$q$], correct = $q$Сильнее натянуть резинки$q$, visual = null where prompt = $q$Что делает катапульту мощнее?$q$ and rank_index = 6;
update tlc_learning.knowledge_questions set prompt = $q$Почему в конструкциях любят треугольники?$q$, options = array[$q$Треугольник не гнётся$q$, $q$Так красивее$q$, $q$Они легче$q$], correct = $q$Треугольник не гнётся$q$, visual = $q${"kind": "truss"}$q$::jsonb where prompt = $q$Почему в конструкциях любят треугольники?$q$ and rank_index = 6;
update tlc_learning.knowledge_questions set prompt = $q$Два мотора крутят одну ось. Как им работать?$q$, options = array[$q$Вместе и с одной скоростью$q$, $q$Как получится$q$, $q$В разные стороны$q$], correct = $q$Вместе и с одной скоростью$q$, visual = null where prompt = $q$Два мотора крутят одну ось. Как они должны работать?$q$ and rank_index = 6;
update tlc_learning.knowledge_questions set prompt = $q$Как запустить два мотора вместе?$q$, options = array[$q$Одним блоком, с одной скоростью$q$, $q$По очереди$q$, $q$Один быстрее другого$q$], correct = $q$Одним блоком, с одной скоростью$q$, visual = null where prompt = $q$Как запустить два мотора синхронно?$q$ and rank_index = 6;
update tlc_learning.knowledge_questions set prompt = $q$Закрылки самолёта двигаются по-разному. Что будет?$q$, options = array[$q$Самолёт накренится$q$, $q$Самолёт ускорится$q$, $q$Ничего$q$], correct = $q$Самолёт накренится$q$, visual = null where prompt = $q$Закрылки самолёта двигаются не синхронно. Что будет?$q$ and rank_index = 6;
update tlc_learning.knowledge_questions set prompt = $q$С чего начать свой проект?$q$, options = array[$q$Придумать, что должен делать робот$q$, $q$Собрать самое сложное$q$, $q$Выбрать цвет деталей$q$], correct = $q$Придумать, что должен делать робот$q$, visual = null where prompt = $q$С чего начать свой проект?$q$ and rank_index = 7;
update tlc_learning.knowledge_questions set prompt = $q$Робот не справляется. Что сделать сначала?$q$, options = array[$q$Найти одну причину и менять по одному$q$, $q$Поменять всё сразу$q$, $q$Начать заново$q$], correct = $q$Найти одну причину и менять по одному$q$, visual = null where prompt = $q$Робот не справляется. Что делать в первую очередь?$q$ and rank_index = 7;
update tlc_learning.knowledge_questions set prompt = $q$Зачем запускать робота много раз?$q$, options = array[$q$Проверить, что он работает всегда$q$, $q$Разрядить батарею$q$, $q$Незачем$q$], correct = $q$Проверить, что он работает всегда$q$, visual = null where prompt = $q$Зачем запускать робота много раз подряд?$q$ and rank_index = 7;

insert into tlc_learning.knowledge_questions (concept, rank_index, prompt, options, correct, points, visual) values
  ($q$Сборка по инструкции$q$, 0, $q$Где нужен штифт с трением?$q$, array[$q$Где деталь не должна крутиться$q$, $q$Где деталь должна крутиться$q$, $q$Нигде$q$], $q$Где деталь не должна крутиться$q$, 2, null),
  ($q$Сборка по инструкции$q$, 0, $q$Куда лучше поставить тяжёлый хаб?$q$, array[$q$Пониже, поближе к колёсам$q$, $q$Повыше$q$, $q$Подальше вперёд$q$], $q$Пониже, поближе к колёсам$q$, 3, null),
  ($q$Мотор и движение$q$, 0, $q$За один оборот колесо проезжает 10 см. Сколько оборотов до 50 см?$q$, array[$q$5$q$, $q$2$q$, $q$10$q$], $q$5$q$, 2, $q${"kind": "wheel", "size": 2}$q$::jsonb),
  ($q$Мотор и движение$q$, 0, $q$Ты держишь колесо рукой, а мотор крутится. Что будет с мотором?$q$, array[$q$Он старается сильнее и нагреется$q$, $q$Сразу выключится$q$, $q$Станет быстрее$q$], $q$Он старается сильнее и нагреется$q$, 3, null),
  ($q$Зубчатая передача$q$, 1, $q$Маленькая шестерня (8 зубьев) крутит большую (24). Что будет со скоростью?$q$, array[$q$Станет в 3 раза меньше$q$, $q$Станет в 3 раза больше$q$, $q$Не изменится$q$], $q$Станет в 3 раза меньше$q$, 2, $q${"kind": "gears", "a": 8, "b": 24}$q$::jsonb),
  ($q$Зубчатая передача$q$, 1, $q$Три шестерни в ряд. Первая крутится по часовой. Как крутится третья?$q$, array[$q$Тоже по часовой$q$, $q$Против часовой$q$, $q$Стоит$q$], $q$Тоже по часовой$q$, 2, $q${"kind": "gearChain", "count": 3}$q$::jsonb),
  ($q$Колесо и ось$q$, 1, $q$Колесо повернулось 2 раза. За один раз оно проезжает около 10 см. Сколько всего?$q$, array[$q$Около 20 см$q$, $q$Около 10 см$q$, $q$Около 5 см$q$], $q$Около 20 см$q$, 3, $q${"kind": "wheel", "size": 2}$q$::jsonb),
  ($q$Колесо и ось$q$, 1, $q$Колёса скользят по полу. Что поможет?$q$, array[$q$Колёса с резиной$q$, $q$Гладкие колёса$q$, $q$Лёгкий корпус$q$], $q$Колёса с резиной$q$, 2, null),
  ($q$Рычаг и захват$q$, 2, $q$Груз весит 1 кг и стоит в 10 см от опоры. Сколько силы нужно в 20 см от опоры?$q$, array[$q$Полкилограмма$q$, $q$2 килограмма$q$, $q$1 килограмм$q$], $q$Полкилограмма$q$, 4, $q${"kind": "lever", "left": 10, "right": 20, "weight": 1}$q$::jsonb),
  ($q$Рычаг и захват$q$, 2, $q$Захват слабо сжимает. Что поможет?$q$, array[$q$Понижающая передача$q$, $q$Повышающая передача$q$, $q$Длиннее пальцы$q$], $q$Понижающая передача$q$, 3, null),
  ($q$Подъём: лифт и подъёмник$q$, 2, $q$Мотор выключили, а груз тянет подъёмник вниз. Что нужно?$q$, array[$q$Тормоз$q$, $q$Мотор побыстрее$q$, $q$Груз потяжелее$q$], $q$Тормоз$q$, 3, null),
  ($q$Подъём: лифт и подъёмник$q$, 2, $q$Как лифту каждый раз останавливаться на своём этаже?$q$, array[$q$Считать от нижней точки$q$, $q$Ехать на глаз$q$, $q$Ехать быстрее$q$], $q$Считать от нижней точки$q$, 4, null),
  ($q$Датчик: расстояние и цвет$q$, 3, $q$Датчик показывает 8 см. Условие: «меньше 10 см». Оно сработает?$q$, array[$q$Да, 8 меньше 10$q$, $q$Нет$q$, $q$Будет ошибка$q$], $q$Да, 8 меньше 10$q$, 2, $q${"kind": "distance", "cm": 8}$q$::jsonb),
  ($q$Датчик: расстояние и цвет$q$, 3, $q$Датчик света смотрит на чёрную линию. Что он покажет?$q$, array[$q$Меньше света, чем на белом$q$, $q$Больше света, чем на белом$q$, $q$Столько же$q$], $q$Меньше света, чем на белом$q$, 3, $q${"kind": "line", "offset": 0}$q$::jsonb),
  ($q$Условие «если»$q$, 3, $q$«Если красный И близко». Когда это сработает?$q$, array[$q$Когда верно и то, и другое$q$, $q$Когда верно что-то одно$q$, $q$Никогда$q$], $q$Когда верно и то, и другое$q$, 4, null),
  ($q$Условие «если»$q$, 3, $q$Как лучше остановиться у стены?$q$, array[$q$Проверять расстояние$q$, $q$Ждать 3 секунды$q$, $q$Считать колёса$q$], $q$Проверять расстояние$q$, 3, null),
  ($q$Дифференциал и сложные передачи$q$, 4, $q$Робот едет по дуге вправо. Какое колесо быстрее?$q$, array[$q$Левое$q$, $q$Правое$q$, $q$Одинаково$q$], $q$Левое$q$, 4, $q${"kind": "curve", "to": "right"}$q$::jsonb),
  ($q$Дифференциал и сложные передачи$q$, 4, $q$Три передачи: 2 к 1, 3 к 1, потом 1 к 2. Что в итоге?$q$, array[$q$3 к 1$q$, $q$6 к 1$q$, $q$4 к 1$q$], $q$3 к 1$q$, 5, null),
  ($q$Цикл и повтор$q$, 4, $q$Робот 3 раза едет вперёд и поворачивает на 120°. Что он нарисует?$q$, array[$q$Треугольник$q$, $q$Квадрат$q$, $q$Круг$q$], $q$Треугольник$q$, 5, $q${"kind": "blocks", "lines": ["повторить 3 раза", "  вперёд", "  поворот 120°"]}$q$::jsonb),
  ($q$Цикл и повтор$q$, 4, $q$Робот едет, пока до стены больше 20 см. Когда он остановится?$q$, array[$q$Когда останется 20 см или меньше$q$, $q$Через 20 секунд$q$, $q$Никогда$q$], $q$Когда останется 20 см или меньше$q$, 4, $q${"kind": "blocks", "lines": ["повторять пока расстояние > 20", "  ехать вперёд"]}$q$::jsonb),
  ($q$Передача движения: кулачок и шатун$q$, 5, $q$Кулачок круглый, но ось не в центре. Что будет со стержнем?$q$, array[$q$Будет подниматься и опускаться$q$, $q$Будет стоять$q$, $q$Будет вращаться$q$], $q$Будет подниматься и опускаться$q$, 4, $q${"kind": "cam"}$q$::jsonb),
  ($q$Передача движения: кулачок и шатун$q$, 5, $q$Диск крутится, шатун толкает стержень. Как двигается стержень?$q$, array[$q$Вперёд-назад$q$, $q$По кругу$q$, $q$Стоит$q$], $q$Вперёд-назад$q$, 5, $q${"kind": "crank"}$q$::jsonb),
  ($q$Переменная и счётчик$q$, 5, $q$Было: счёт = 3. Блок «изменить счёт на 2». Что теперь в счёте?$q$, array[$q$5$q$, $q$2$q$, $q$6$q$], $q$5$q$, 3, $q${"kind": "blocks", "lines": ["счёт = 3", "изменить счёт на 2"]}$q$::jsonb),
  ($q$Переменная и счётчик$q$, 5, $q$Чем удобна переменная?$q$, array[$q$Меняешь в одном месте, работает везде$q$, $q$Ничем$q$, $q$Она быстрее$q$], $q$Меняешь в одном месте, работает везде$q$, 4, null),
  ($q$Устойчивая конструкция и сила$q$, 6, $q$Кран падает с грузом. Что НЕ поможет?$q$, array[$q$Удлинить стрелу$q$, $q$Добавить противовес$q$, $q$Сделать основание шире$q$], $q$Удлинить стрелу$q$, 6, $q${"kind": "crane"}$q$::jsonb),
  ($q$Устойчивая конструкция и сила$q$, 6, $q$Рамка из 4 балок шатается. Что поможет?$q$, array[$q$Балка по диагонали$q$, $q$Ещё один штифт$q$, $q$Покрасить$q$], $q$Балка по диагонали$q$, 5, $q${"kind": "truss"}$q$::jsonb),
  ($q$Синхронность узлов$q$, 6, $q$Как проверить, что колёса едут одинаково?$q$, array[$q$Проехать прямо 2 метра и посмотреть$q$, $q$Посмотреть на цвет колёс$q$, $q$Выключить хаб$q$], $q$Проехать прямо 2 метра и посмотреть$q$, 5, null),
  ($q$Синхронность узлов$q$, 6, $q$Подъёмник на двух моторах перекашивается. Что сделать?$q$, array[$q$Запустить моторы одним блоком$q$, $q$Выключить один мотор$q$, $q$Одному дать 100, другому 10$q$], $q$Запустить моторы одним блоком$q$, 6, null),
  ($q$ПИД-регулятор$q$, 7, $q$Робот сдвинулся от линии вправо. Что сделает P-регулятор?$q$, array[$q$Повернёт влево$q$, $q$Остановит робота$q$, $q$Повернёт вправо$q$], $q$Повернёт влево$q$, 5, $q${"kind": "line", "offset": 40}$q$::jsonb),
  ($q$ПИД-регулятор$q$, 7, $q$Робот сильно виляет на линии. Что уменьшить в первую очередь?$q$, array[$q$P (поворот на ошибку)$q$, $q$D (успокоитель)$q$, $q$Ничего$q$], $q$P (поворот на ошибку)$q$, 6, $q${"kind": "wave"}$q$::jsonb),
  ($q$ПИД-регулятор$q$, 7, $q$Что делает D в ПИД-регуляторе?$q$, array[$q$Успокаивает колебания$q$, $q$Увеличивает ошибку$q$, $q$Разгоняет мотор$q$], $q$Успокаивает колебания$q$, 6, $q${"kind": "wave"}$q$::jsonb),
  ($q$Стратегия заезда$q$, 7, $q$На заезд 2 минуты. Миссии: 20 очков за 50 с, 30 за 50 с, 60 за 70 с. Что выбрать?$q$, array[$q$Вторую и третью: 90 очков$q$, $q$Первую и вторую: 50 очков$q$, $q$Все три$q$], $q$Вторую и третью: 90 очков$q$, 6, null),
  ($q$Свой проект: идея, сборка, программа$q$, 7, $q$Как записать итог проекта, чтобы другой повторил?$q$, array[$q$Схема, программа и список проблем$q$, $q$Только фото$q$, $q$Ничего$q$], $q$Схема, программа и список проблем$q$, 5, null),
  ($q$Поиск ошибок$q$, 7, $q$Робот каждый раз останавливается в одном месте. Что сделать?$q$, array[$q$Проверить это место: свет, бугор, условие$q$, $q$Заменить хаб$q$, $q$Начать заново$q$], $q$Проверить это место: свет, бугор, условие$q$, 5, null),
  ($q$Python в Pybricks$q$, 7, $q$Как в Pybricks запустить мотор на 360° в секунду?$q$, array[$q$motor.run(360)$q$, $q$motor.go(360)$q$, $q$motor.speed = 360$q$], $q$motor.run(360)$q$, 6, null);

commit;
