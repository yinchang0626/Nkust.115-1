# 🦖 HealthMonster (健康怪獸) - 畢業專題開發進度與架構說明

> **專案簡介**：本專案為糖尿病健康管理與怪獸養成遊戲結合的 Web APP，旨在透過 Gamification（遊戲化機制）鼓勵使用者養成持續紀錄血糖、飲食、飲水與運動的良好習慣，並結合專業醫師端遠端照護監控中心與怪獸冒險戰鬥 RPG 系統。

---

## 📌 專案基本資訊 (Project Overview)

- **專案路徑**：`D:\程式\畢業專題`
- **技術架構**：
  - **後端 (Backend)**: Python 3.11 + Flask Framework (`app.py`)
  - **資料庫 (Database)**: SQLite 3 (`database.py` -> `health_data.db`)
  - **AI 視覺辨識 (AI Vision)**: Google Gemini 2.5 Flash API (`gemini_api.py`, `GeminiService.php`)
  - **前端 (Frontend)**: HTML5 (`templates/index.html`) + Vanilla CSS (`static/css/style.css`) + JavaScript ES6 (`static/js/main.js`) + Tailwind CSS CDN + Chart.js + Lucide Icons
- **預設服務網址**：`http://127.0.0.1:5000` (啟動指令：`python app.py`)

---

## 🚀 目前完成之核心功能與開發進度 (Features Implemented)

### 1. 🦖 健康怪獸養成與動態系統 (Monster Gamification)
- **角色動態成長**：角色始終保持小恐龍 🦖 (LV.2+) 或小蜥蜴 🦎 (LV.1)，搭配彈跳 (bounce) 微動畫與光暈。
- **固定習慣養成獎勵**：點擊怪獸培育消耗 **100 💎**，固定增加 **+20 成長能量**（鼓勵使用者維持持續紀錄習慣，獎勵機制不因血糖高低懲罰扣減）。
- **怪獸狀態 Header**：實時顯示當前怪獸等級 (LV.1/LV.2)、`0/500` 成長能量條與 💎 鑽石總數。

### 2. 🔒 帳號認證與多使用者資料隔離 (Auth & Data Isolation)
- **AuthModal 全螢幕登入/註冊**：未登入時自動顯示全螢幕驗證遮罩，支援新使用者註冊（暱稱、Email、密碼、角色）與舊使用者登入。密碼採用 `werkzeug.security` 進行安全性哈希加密。
- **資料庫權限隔離**：所有紀錄表均設有 `user_id` 外鍵，所有 API 端點均過濾登入者身分，確保不同帳號間數據 **100% 獨立隔離**。
- **登出與憑證保存**：Header 顯示目前登入者暱稱與登出按鈕，認證 Token 儲存於 `localStorage`。

### 3. 📋 四大健康指標紀錄 (Core Health Tracking)
- 💧 **補充水分**：支援根據體重計算建議每日水量 (`體重 x 30ml`)，提供喝一口 (60ml) / 喝大口 (100ml) 快捷按鈕。
- 🩸 **紀錄血糖**：支援選擇日期、時間、時段標籤（餐前、餐後、睡前、不指定）與數字輸入。
- 🚶 **出發散步**：開啟 GPS 移動追蹤與模擬計步，實時累計步數、距離 (m/km) 與熱量消耗 (kcal)。
- 📸 **AI 飲食照片辨識與多維營養分析 (Gemini 2.5 Flash API)**：
  - **總熱量 (kcal)**
  - **碳水化合物 (g)** (控糖焦點)
  - 🌟 **膳食纖維 (g)** (常看指標)
  - 🌟 **精緻糖分 (g)** (常看指標)
  - **蛋白質 (g)** & **脂肪 (g)**
  - 🌟 **鈉含量 (mg)** (常看指標)
  - 🌟 **預估 GI 升糖指數** (低 GI 🟢 / 中 GI 🟡 / 高 GI 🔴)
  - **專業營養師控糖飲食建議卡**

### 4. 📊 底部三主分頁佈局 (Navigation & Views)
- **底部三大頁籤**：**`【養成】`**、**`【健康報告】`** 與 **`【冒險】`**。
- **【健康報告】模組**：
  - 🩸 **血糖歷史趨勢圖** (Chart.js 折線圖)
  - 💧/🚶 **喝水與運動習慣統計圖** (Chart.js 雙軸柱狀圖)
  - 🥗 **近期飲食多維營養累積** (熱量、碳水、膳食纖維 🌟、精緻糖 🌟、蛋白質、鈉含量 🌟)
  - 📜 **查看詳細歷史紀錄明細** (點擊按鈕彈出個人完整日誌時間戳清單 Modal)
  - 🏆 **習慣養成關懷與鼓勵卡**

### 5. ⚔️ 怪獸數值培養與關卡冒險戰鬥系統 (Monster RPG & Battles)
- **六大戰鬥屬性培養**：
  - ❤️ **HP (生命值)**、⚔️ **ATK (攻擊力)**、🛡️ **DEF (防禦力)**、💨 **SPD (速度)**、🎯 **CRT (暴擊率)**、🔥 **CRT_DMG (暴擊傷害)**
  - 支援消耗日常健康紀錄獲得的 **💎 鑽石** 升級個別屬性（成本隨等級遞增：`等級 × 80` 💎）。
- **10 個冒險關卡（第 1 關 ~ 第 10 關）**：
  - 關卡命名依序推進（第 1 關至第 10 關），逐關通關解鎖。
  - 各關卡具備不同的敵人數值（史萊姆 🟢、暗影蝙蝠 🦇、石甲龜 🪨、水母幽靈 🪼、岩漿蜥蜴 🔥、冰霜巨狼 🐺、閃電鷹 🦅、骷髏騎士 💀、虛空魔眼 👁️、遠古黑龍 🐉）。
- **回合制戰鬥模擬引擎與特效**：
  - **速度 (SPD)** 決定每回合先手順序。
  - **傷害與防禦減傷**：`傷害 = max(1, ATK - DEF/2) × 隨機浮動 (0.85~1.15)`。
  - **暴擊判定**：依暴擊率觸發 ⚡ 爆擊與額外倍率傷害。
  - **動態戰鬥動畫**：逐回合輪流出招（400ms 間隔）、受擊震動晃動 (`battle-shake`)、浮動飄出扣血數字 (`damage-number`)、HP 血條平滑扣減動畫、戰鬥日誌即時滾動。
- 🏆 **一次性首通獎勵機制 (One-Time First Clear Reward)**：
  - 只有**首次通關**該關卡（`stage_id > max_stage_cleared`）時會發放 💎 鑽石與 ⚡ 成長能量獎勵，並解鎖下一關。
  - 支援**重複挑戰已通關關卡**（方便練習與測試數值），通關時提示「✨ 再次通關成功！（已領取過首通獎勵）」，不重複發放獎勵。
  - 關卡列表即時標記：未通關顯示「首通: 💎/⚡ 獎勵」，已通關顯示「首通已領取」。
- 🎨 **資料驅動設計（圖片不寫死）**：
  - 所有玩家怪獸與敵方角色外觀均採用 `renderCreatureVisual(emoji, imageUrl)` 渲染。
  - 資料庫與關卡配置皆包含 `emoji` 與 `image` 兩個欄位。
  - 若有填入圖片路徑自動顯示 `<img>` 圖片；留空時自動 Fallback 為 Emoji，日後置入自製圖片素材無縫替換。

### 6. 👨‍⚕️ 專業醫師端照護與醫病綁定系統 (Doctor Portal & Binding)
- **角色雙軌制與獨立介面分流 (UI Decoupling)**：
  - **病患登入 (Patient Mode)**：呈現在手機擬真容器內，具備【養成】、【健康報告】與【冒險】三大分頁。
  - **醫師登入 (Doctor Portal Mode)**：自動切換為全螢幕/寬螢幕專業醫療控制台，專注於病患名冊與健康數據追蹤。
- **專屬醫師 6 碼代碼**：醫師註冊時系統自動配發不重複專屬綁定代碼（例如 `DR8888`），病患於健康報告中輸入代碼即可授權綁定。
- **嚴格一對一綁定限制**：資料庫設定 `patient_user_id UNIQUE`，限制病患一次只能綁定一位主治醫師。
- **醫師專屬控制台**：
  - 實時列出所有已授權照護之病患清單。
  - 即時血糖風險警示系統（⚠️ 異常高/低血糖紅框警示、需注意黃框、平穩綠框）。
  - 病患姓名/Email 關鍵字即時搜尋。
- **病患詳細病歷與健康圖表 Modal (支援 7日 / 30日 / 90日 切換)**：
  - 🩸 **血糖歷史趨勢圖**（7日逐筆、30日每3日高低點聚合、90日每週聚合）。
  - 💧/🚶 **生活習慣計算**：動態計算飲水量與散步步數之每日平均值。
  - 🥗 **近期 AI 飲食明細**：檢視食物照片、熱量、碳水、纖維與 GI 升糖指數。
  - **雙向醫囑與衛教叮嚀發送**：醫師可直接撰寫醫囑送達病患端。

---

## 🗄️ 資料庫架構設計 (SQLite 3 - `health_data.db`)

本專案使用 SQLite 3 本地關聯式資料庫，共包含 8 張資料表：

| 資料表名稱 | 用途說明 | 核心欄位 |
|-----------|----------|----------|
| `users` | 使用者帳號與點數 | `id`, `name`, `email`, `password_hash`, `role`, `doctor_code`, `points`, `growth_energy`, `weight` |
| `doctor_bindings` | 醫病一對一授權綁定 | `id`, `patient_user_id (UNIQUE)`, `doctor_user_id`, `created_at` |
| `doctor_advices` | 醫師發送之醫囑叮嚀 | `id`, `doctor_user_id`, `patient_user_id`, `content`, `created_at` |
| `water_logs` | 飲水紀錄 | `id`, `user_id`, `amount`, `log_date`, `note` |
| `glucose_logs` | 血糖紀錄 | `id`, `user_id`, `value`, `timing`, `log_date`, `note` |
| `walk_logs` | 散步與運動紀錄 | `id`, `user_id`, `steps`, `distance_km`, `duration_min`, `calories_burned`, `log_date` |
| `food_logs` | 飲食與 Gemini AI 營養分析 | `id`, `user_id`, `food_name`, `calories`, `carbs`, `protein`, `fat`, `fiber`, `sugar`, `sodium`, `gi_level`, `nutrition_advice`, `image_path` |
| `monster_stats` | 怪獸戰鬥數值與關卡進度 | `id`, `user_id (UNIQUE)`, `hp`, `atk`, `def`, `spd`, `crt`, `crt_dmg`, `hp_level`~`crt_dmg_level`, `max_stage_cleared`, `total_battles`, `total_wins`, `monster_emoji`, `monster_image` |

---

## 🧪 預設模範示範帳號 (Demo Accounts)

專案已內建全套病患與醫師測試帳號，可用於畢業專題現場展示：

1. **🦖 模範病患帳號**：
   - **Email**: `demo@health.com` / **密碼**: `123456`
   - **暱稱**: `健康模範小恐龍`
   - **狀態**: 已綁定「陳建銘 院長醫師 (`DR8888`)」，包含 90 天完整健康歷史數據，怪獸戰鬥數值與關卡已就緒。

2. **👨‍⚕️ 示範醫師帳號**：
   - **Email**: `doctor@health.com` / **密碼**: `123456`
   - **姓名**: `陳建銘 院長醫師` (醫師專屬代碼: `DR8888`)
   - **狀態**: 可立即在醫師端看到已綁定的「健康模範小恐龍」之完整健康數據並發送醫囑。

---

## 📁 專案關鍵檔案結構 (File Structure)

```
D:\程式\畢業專題\
├── app.py                  # Flask 主程式 (RESTful APIs + Auth + Gemini AI + 醫師端 + 戰鬥與數值 API)
├── database.py             # SQLite 資料庫初始化與 8 張資料表結構
├── gemini_api.py           # Gemini 2.5 Flash API 通訊腳本
├── seed_demo_user.py       # 模範病患與示範醫師數據生成腳本
├── health_data.db          # SQLite 本地資料庫檔案
├── PROJECT_PROGRESS.md     # 本專案完整開發進度與架構說明文件
├── README.md               # 專案說明文件
├── static/
│   ├── css/style.css       # 視覺樣式、動畫 (受擊震動、傷害數字、勝利脈衝)
│   ├── js/main.js          # 前端核心邏輯、Auth、醫師端、Chart.js、戰鬥引擎與動畫
│   └── uploads/            # 使用者飲食照片上傳目錄
└── templates/
    └── index.html          # 前端主頁面 (病患手機容器 + 養成/報告/冒險分頁 + 醫師控制台 + 戰鬥彈窗)
```

---

## 💡 啟動與展示指南 (Quick Start)

1. 開啟終端機並移動至專案目錄：
   ```powershell
   cd "D:\程式\畢業專題"
   ```
2. 啟動 Flask 伺服器：
   ```powershell
   python app.py
   ```
3. 以瀏覽器存取：
   `http://localhost:5000` 或 `http://127.0.0.1:5000`
4. 體驗流程：
   - **病患端體驗**：登入 `demo@health.com` / `123456`
     - 【養成】：記錄飲水、血糖、散步與 AI 飲食辨識獲得 💎 鑽石。
     - 【健康報告】：查看 7 天血糖趨勢圖與飲食多維分析。
     - 【冒險】：使用 💎 鑽石訓練 HP/ATK/DEF/SPD 等屬性，挑戰第 1 關 ~ 第 10 關，觀看回合制自動戰鬥動畫與獲取一次性首通獎勵！
   - **醫師端體驗**：登出後輸入 `doctor@health.com` / `123456`
     - 進入寬螢幕醫師智慧照護中心，查看病患 7/30/90 日病歷圖表與發送醫囑。
