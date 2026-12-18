import sqlite3
import datetime
import random
from werkzeug.security import generate_password_hash
from database import DB_PATH, init_db

def seed_demo_user():
    init_db()
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()

    # 1. 刪除或更新測試帳號 demo@health.com (病患) 與 doctor@health.com (醫師)
    cursor.execute('DELETE FROM users WHERE email IN (?, ?)', ('demo@health.com', 'doctor@health.com'))

    password_hash = generate_password_hash('123456')
    cursor.execute('''
        INSERT INTO users (name, email, password_hash, role, doctor_code, points, growth_energy, weight)
        VALUES (?, ?, ?, 'patient', NULL, 9800, 2340, 65.0)
    ''', ('健康模範小恐龍', 'demo@health.com', password_hash))
    user_id = cursor.lastrowid

    # 建立示範醫師帳號
    cursor.execute('''
        INSERT INTO users (name, email, password_hash, role, doctor_code, points, growth_energy, weight)
        VALUES (?, ?, ?, 'doctor', 'DR8888', 0, 0, 70.0)
    ''', ('陳建銘 院長醫師', 'doctor@health.com', password_hash))
    doctor_id = cursor.lastrowid

    # 建立示範綁定 (病患綁定陳醫師)
    cursor.execute('DELETE FROM doctor_bindings WHERE patient_user_id = ?', (user_id,))
    cursor.execute('INSERT INTO doctor_bindings (patient_user_id, doctor_user_id) VALUES (?, ?)', (user_id, doctor_id))

    # 建立醫師過往叮嚀/醫囑
    cursor.execute('DELETE FROM doctor_advices WHERE patient_user_id = ?', (user_id,))
    cursor.execute('''
        INSERT INTO doctor_advices (doctor_user_id, patient_user_id, content, created_at)
        VALUES (?, ?, ?, DATETIME('now', '-2 days', 'localtime'))
    ''', (doctor_id, user_id, '近期餐後血糖控制得非常優良！請繼續維持每天 6000 步散步與充足飲水，下次回診見。'))

    print(f"Created demo patient: '健康模範小恐龍' (ID: {user_id})")
    print(f"Created demo doctor: '陳建銘 院長醫師' (ID: {doctor_id}, Code: DR8888)")

    today = datetime.date.today()

    # 食物輪替清單（早/午/晚）
    breakfast_menu = [
        ('無糖豆漿與燕麥地瓜早餐', 290, 35, 16, 7, 5.2, 6, 140, '低', '富含優質大豆蛋白與膳食纖維，升糖平緩穩定。'),
        ('水煮蛋全麥吐司', 310, 38, 18, 8, 4.5, 5, 320, '低', '全麥吐司提供複合碳水，搭配蛋白質控制血糖上升速度。'),
        ('燕麥粥加藍莓', 260, 42, 9, 4, 6.0, 8, 90, '低', '燕麥β-葡聚糖有助降低飯後血糖反應。'),
        ('希臘優格加堅果', 280, 22, 20, 14, 2.0, 10, 110, '低', '高蛋白早餐有效延緩餐後血糖上升。'),
        ('地瓜蒸雞蛋', 270, 33, 17, 6, 3.8, 7, 160, '低', '地瓜富含膳食纖維，雞蛋提供優質蛋白。'),
    ]
    lunch_menu = [
        ('香煎雞胸肉藜麥溫沙拉', 460, 40, 35, 12, 6.8, 4, 420, '低', '豐富多色蔬菜與藜麥，優質高蛋白促進肌肉修復與控糖。'),
        ('糙米飯炒時蔬豆腐', 420, 55, 18, 9, 5.5, 6, 380, '低', '植物蛋白搭配複合碳水，升糖指數低且飽足感強。'),
        ('鮮蝦蒟蒻麵', 350, 28, 30, 5, 8.2, 3, 510, '低', '蒟蒻幾乎不含熱量，蝦肉富含高蛋白低脂肪。'),
        ('烤雞腿飯配花椰菜', 490, 52, 32, 11, 5.0, 5, 440, '中', '雞腿去皮減少飽和脂肪，搭配大量蔬菜增加纖維。'),
        ('牛肉蔬菜湯麵', 430, 48, 28, 8, 4.8, 7, 620, '中', '牛肉提供鐵質與B12，蔬菜增加維生素與纖維。'),
    ]
    dinner_menu = [
        ('清蒸烤鮭魚佐花椰菜糙米飯', 530, 55, 32, 18, 6.1, 5, 510, '中', '深海鮭魚提供豐富 Omega-3，糙米維持長效飽足感。'),
        ('番茄豆腐味噌湯配五穀飯', 400, 60, 20, 7, 7.2, 8, 480, '低', '味噌富含益生菌，番茄茄紅素有抗氧化效果。'),
        ('清炒時蔬雞絲烏龍麵', 450, 62, 25, 8, 4.9, 6, 550, '中', '烏龍麵升糖指數較白飯低，蔬菜量充足。'),
        ('鱸魚豆腐煲搭配燙青菜', 480, 45, 38, 10, 5.8, 4, 490, '低', '低脂高蛋白組合，非常適合糖尿病患者。'),
        ('雞肉咖哩搭配花椰菜飯', 510, 50, 30, 16, 5.5, 7, 530, '中', '花椰菜飯替代白飯大幅降低碳水與升糖負荷。'),
    ]

    # 2. 產生過去 90 天的健康紀錄
    for day_offset in range(89, -1, -1):
        target_date = today - datetime.timedelta(days=day_offset)
        date_str = target_date.isoformat()
        r = random.Random(day_offset)  # 固定種子讓資料可重現

        # 🩸 血糖 (有真實的日週期波動)
        base_pre = r.randint(85, 100)
        base_post = r.randint(118, 145)
        base_sleep = r.randint(98, 115)
        cursor.execute('INSERT INTO glucose_logs (user_id, value, timing, log_date, created_at, note) VALUES (?, ?, ?, ?, ?, ?)',
                       (user_id, base_pre,   '餐前', date_str, f"{date_str} 08:00:00", '早餐前'))
        cursor.execute('INSERT INTO glucose_logs (user_id, value, timing, log_date, created_at, note) VALUES (?, ?, ?, ?, ?, ?)',
                       (user_id, base_post,  '餐後', date_str, f"{date_str} 12:30:00", '午餐後 2 小時'))
        cursor.execute('INSERT INTO glucose_logs (user_id, value, timing, log_date, created_at, note) VALUES (?, ?, ?, ?, ?, ?)',
                       (user_id, base_sleep, '睡前', date_str, f"{date_str} 21:30:00", '準備就寢'))

        # 💧 飲水 (1800~2400ml 波動)
        water_amounts = [r.randint(400, 700), r.randint(400, 600), r.randint(300, 500), r.randint(200, 400)]
        times = ['08:30:00', '13:00:00', '17:30:00', '20:30:00']
        notes = ['早晨補充水分', '午後補充水分', '晚餐前補充水分', '晚間補充水分']
        for amt, t, note in zip(water_amounts, times, notes):
            cursor.execute('INSERT INTO water_logs (user_id, amount, log_date, created_at, note) VALUES (?, ?, ?, ?, ?)',
                           (user_id, amt, date_str, f"{date_str} {t}", note))

        # 🚶 走路 (4000~8000 步波動，週末較多)
        is_weekend = target_date.weekday() >= 5
        steps = r.randint(5500, 8000) if is_weekend else r.randint(3800, 6500)
        km = round(steps * 0.00075, 3)
        cal = round(steps * 0.04, 1)
        cursor.execute('INSERT INTO walk_logs (user_id, steps, distance_km, duration_min, calories_burned, log_date, created_at, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                       (user_id, steps, km, r.randint(30, 60), cal, date_str, f"{date_str} 19:30:00", '晚間散步健走'))

        # 🥗 飲食 (三餐輪替)
        b = breakfast_menu[day_offset % len(breakfast_menu)]
        l = lunch_menu[(day_offset + 1) % len(lunch_menu)]
        d = dinner_menu[(day_offset + 2) % len(dinner_menu)]

        for food, meal_time, meal_type in [(b, '08:15:00', '早餐'), (l, '12:15:00', '午餐'), (d, '18:45:00', '晚餐')]:
            name, cal_f, carbs, protein, fat, fiber, sugar, sodium, gi, advice = food
            cursor.execute('''
                INSERT INTO food_logs
                (user_id, food_name, calories, carbs, protein, fat, fiber, sugar, sodium, gi_level, nutrition_advice, image_path, meal_type, log_date, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ''', (user_id, name, cal_f, carbs, protein, fat, fiber, sugar, sodium, gi, advice,
                  '/static/uploads/test.jpg', meal_type, date_str, f"{date_str} {meal_time}"))

    conn.commit()
    conn.close()
    print(f"Demo user 90-day health history seeded successfully!")

if __name__ == '__main__':
    seed_demo_user()
