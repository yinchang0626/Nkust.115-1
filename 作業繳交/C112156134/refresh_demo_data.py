"""Add missing recent demo records without replacing accounts or existing logs."""
import datetime
import random
import sqlite3
from database import DB_PATH


def refresh():
    today = datetime.date.today()
    counts = {}
    with sqlite3.connect(DB_PATH) as conn:
        row = conn.execute('SELECT id FROM users WHERE email = ?', ('demo@health.com',)).fetchone()
        if not row:
            raise RuntimeError('Demo account does not exist')
        user_id = row[0]
        for table in ('glucose_logs', 'water_logs', 'walk_logs', 'food_logs'):
            counts[table] = 0
            existing = {r[0] for r in conn.execute(f'SELECT DISTINCT log_date FROM {table} WHERE user_id = ?', (user_id,))}
            for offset in range(89, -1, -1):
                day = today - datetime.timedelta(days=offset)
                date = day.isoformat()
                if date in existing:
                    continue
                rng = random.Random(day.toordinal())
                if table == 'glucose_logs':
                    for timing, time, value in [('餐前', '08:00:00', rng.randint(88, 115)), ('餐後', '13:00:00', rng.randint(125, 178)), ('睡前', '21:00:00', rng.randint(100, 135))]:
                        conn.execute('INSERT INTO glucose_logs(user_id,value,timing,log_date,created_at,note) VALUES(?,?,?,?,?,?)',
                                     (user_id, value, timing, date, date + ' ' + time, '示範資料 · ' + timing))
                        counts[table] += 1
                elif table == 'water_logs':
                    for time in ('08:30:00', '12:30:00', '16:00:00', '20:00:00'):
                        conn.execute('INSERT INTO water_logs(user_id,amount,log_date,created_at,note) VALUES(?,?,?,?,?)',
                                     (user_id, rng.randrange(350, 601, 50), date, date + ' ' + time, '示範資料 · 補充飲水'))
                        counts[table] += 1
                elif table == 'walk_logs':
                    steps = rng.randint(4000, 8500)
                    conn.execute('INSERT INTO walk_logs(user_id,steps,distance_km,duration_min,calories_burned,log_date,created_at,note) VALUES(?,?,?,?,?,?,?,?)',
                                 (user_id, steps, round(steps * .0007, 2), 45, round(steps * .04), date, date + ' 19:00:00', '示範資料 · 散步'))
                    counts[table] += 1
                else:
                    meals = [('早餐', '08:15:00', '全麥吐司與無糖豆漿', 340, 40, 20, 11),
                             ('午餐', '12:00:00', '雞胸肉糙米便當', 560, 65, 38, 16),
                             ('晚餐', '18:00:00', '鮭魚蔬菜飯', 590, 62, 32, 24)]
                    for meal, time, name, calories, carbs, protein, fat in meals:
                        conn.execute('INSERT INTO food_logs(user_id,food_name,calories,carbs,protein,fat,fiber,sugar,sodium,gi_level,nutrition_advice,meal_type,log_date,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
                                     (user_id, name, calories, carbs, protein, fat, rng.randint(4, 8), rng.randint(3, 9), rng.randint(200, 650), '中', '示範資料，營養數值為測試用途。', meal, date, date + ' ' + time))
                        counts[table] += 1
        print('Date range:', today - datetime.timedelta(days=89), 'to', today)
        print('Added:', counts)
        for table in counts:
            print('Today', table, conn.execute(f'SELECT COUNT(*) FROM {table} WHERE user_id=? AND log_date=?', (user_id, today.isoformat())).fetchone()[0])


if __name__ == '__main__':
    refresh()
