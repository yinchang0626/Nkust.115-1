import sqlite3
import os

DB_PATH = os.path.join(os.path.dirname(__file__), 'health_data.db')

def get_db_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    conn = get_db_connection()
    cursor = conn.cursor()

    # 1. 使用者帳號表 Users (新增 role, doctor_code)
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            role TEXT DEFAULT 'patient', -- 'patient' 病患 或 'doctor' 醫師
            doctor_code TEXT UNIQUE,     -- 醫師專屬 6 碼綁定代碼 (僅 doctor 有)
            points INTEGER DEFAULT 2000,
            growth_energy INTEGER DEFAULT 110,
            weight REAL DEFAULT 60.0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    ''')

    # 自動遷移檢查舊表欄位 (若尚未有 role, doctor_code 則新增)
    cursor.execute("PRAGMA table_info(users)")
    existing_cols = [col[1] for col in cursor.fetchall()]
    if 'role' not in existing_cols:
        cursor.execute("ALTER TABLE users ADD COLUMN role TEXT DEFAULT 'patient'")
    if 'doctor_code' not in existing_cols:
        cursor.execute("ALTER TABLE users ADD COLUMN doctor_code TEXT")

    # 2. 醫病綁定表 Doctor Bindings (限制病患一次只能綁定一個醫生：patient_user_id UNIQUE)
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS doctor_bindings (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            patient_user_id INTEGER UNIQUE NOT NULL,
            doctor_user_id INTEGER NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (patient_user_id) REFERENCES users (id) ON DELETE CASCADE,
            FOREIGN KEY (doctor_user_id) REFERENCES users (id) ON DELETE CASCADE
        )
    ''')

    # 3. 醫師給病患的醫囑/叮嚀 Advice Logs
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS doctor_advices (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            doctor_user_id INTEGER NOT NULL,
            patient_user_id INTEGER NOT NULL,
            content TEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (doctor_user_id) REFERENCES users (id) ON DELETE CASCADE,
            FOREIGN KEY (patient_user_id) REFERENCES users (id) ON DELETE CASCADE
        )
    ''')

    # 4. 喝水紀錄表 Water Logs (帶 user_id)
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS water_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            amount INTEGER NOT NULL,
            log_date DATE DEFAULT (DATE('now', 'localtime')),
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            note TEXT,
            FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
        )
    ''')

    # 5. 血糖紀錄表 Glucose Logs (帶 user_id)
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS glucose_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            value REAL NOT NULL,
            timing TEXT NOT NULL, -- 餐前 / 餐後 / 睡前 / 不指定
            log_date DATE DEFAULT (DATE('now', 'localtime')),
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            note TEXT,
            FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
        )
    ''')

    # 6. 走路距離 / 步數紀錄表 Walk Logs (帶 user_id)
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS walk_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            steps INTEGER NOT NULL,
            distance_km REAL NOT NULL,
            duration_min INTEGER DEFAULT 0,
            calories_burned REAL DEFAULT 0,
            log_date DATE DEFAULT (DATE('now', 'localtime')),
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            note TEXT,
            FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
        )
    ''')

    # 7. 吃東西與 AI 營養辨識紀錄表 Food Logs (帶 user_id)
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS food_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            food_name TEXT NOT NULL,
            calories REAL DEFAULT 0,
            carbs REAL DEFAULT 0,
            protein REAL DEFAULT 0,
            fat REAL DEFAULT 0,
            fiber REAL DEFAULT 0,
            sugar REAL DEFAULT 0,
            sodium REAL DEFAULT 0,
            gi_level TEXT DEFAULT '中',
            nutrition_advice TEXT,
            image_path TEXT,
            meal_type TEXT DEFAULT '正餐',
            log_date DATE DEFAULT (DATE('now', 'localtime')),
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
        )
    ''')

    if 'nutrition_details' not in {row[1] for row in cursor.execute('PRAGMA table_info(food_logs)')}:
        cursor.execute("ALTER TABLE food_logs ADD COLUMN nutrition_details TEXT DEFAULT '{}'")

    # 8. 怪物能力值表 Monster Stats
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS monster_stats (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER UNIQUE NOT NULL,
            hp INTEGER DEFAULT 100,
            atk INTEGER DEFAULT 10,
            def INTEGER DEFAULT 5,
            spd INTEGER DEFAULT 8,
            crt INTEGER DEFAULT 5,
            crt_dmg INTEGER DEFAULT 150,
            hp_level INTEGER DEFAULT 1,
            atk_level INTEGER DEFAULT 1,
            def_level INTEGER DEFAULT 1,
            spd_level INTEGER DEFAULT 1,
            crt_level INTEGER DEFAULT 1,
            crt_dmg_level INTEGER DEFAULT 1,
            max_stage_cleared INTEGER DEFAULT 0,
            total_battles INTEGER DEFAULT 0,
            total_wins INTEGER DEFAULT 0,
            monster_emoji TEXT DEFAULT '🦖',
            monster_image TEXT DEFAULT '',
            FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
        )
    ''')

    conn.commit()
    conn.close()
    print("Database with user roles, doctor bindings, health tracking and monster stats initialized successfully.")

if __name__ == '__main__':
    init_db()
