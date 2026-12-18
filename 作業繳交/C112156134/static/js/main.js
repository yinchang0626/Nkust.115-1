let currentUser = null;
let isRegisterMode = false; // 預設登入模式
let currentAuthRole = 'patient'; // 'patient' 或 'doctor'

let state = {
    points: 2000,
    growthEnergy: 110,
    glucose: 110,
    water: 0,
    weight: 65,
    steps: 0,
    distanceM: 0,       // 今日累計距離(公尺)
    selectedGlucoseTag: '不指定',
    currentWaterInput: 0,
    isWalking: false,
    walkStepsSession: 0,
    gpsWatchId: null,
    currentAiResult: null,
    selectedFoodFile: null,
    // 醫病綁定狀態
    doctorBinding: null,
    doctorAdvices: []
};

let reportGlucoseChart = null;
let reportHabitsChart = null;
let doctorPatientGlucoseChart = null;
let currentReportDays = 7;  // 目前報告天數區間
let doctorPatientsList = []; // 醫師端暫存之病患清單
let currentViewingPatientId = null; // 醫師當前正在查看的病患 ID

// 生物圖像渲染 (優先使用 image，無則 fallback emoji)
function renderCreatureVisual(emoji, imageUrl, sizeClass = 'text-6xl') {
    if (imageUrl) {
        return `<img src="${imageUrl}" alt="creature" class="${sizeClass} object-contain drop-shadow-lg">`;
    }
    return `<span class="${sizeClass} drop-shadow-lg">${emoji}</span>`;
}

let monsterStats = null;  // Current monster stats from server
let battleStages = [];    // All stages

document.addEventListener('DOMContentLoaded', () => {
    lucide.createIcons();

    const today = new Date().toISOString().split('T')[0];
    const nowTime = new Date().toTimeString().split(' ')[0].substring(0, 5);
    const dateInput = document.getElementById('input-glucose-date');
    const timeInput = document.getElementById('input-glucose-time');
    if (dateInput) dateInput.value = today;
    if (timeInput) timeInput.value = nowTime;

    // 1. 檢查 LocalStorage 憑證
    const savedUser = localStorage.getItem('user');
    const savedToken = localStorage.getItem('token');
    if (savedUser && savedToken) {
        currentUser = JSON.parse(savedUser);
        document.getElementById('modal-auth').classList.add('hidden');
        applyUserRoleUI();
    } else {
        document.getElementById('modal-auth').classList.remove('hidden');
        toggleAuthMode(false); // 預設顯示登入
    }

    // 2. 綁定怪獸培育互動
    const monsterBtn = document.getElementById('monster-avatar-btn');
    if (monsterBtn) monsterBtn.addEventListener('click', handleMonsterCultivate);
});

// 套用登入角色專屬獨立畫面 (病患手機養成介面 vs 醫師專業寬螢幕控制台)
function applyUserRoleUI() {
    if (!currentUser) return;

    const patientContainer = document.getElementById('patient-app-container');
    const doctorContainer = document.getElementById('doctor-app-container');

    if (currentUser.role === 'doctor') {
        // 👨‍⚕️ 醫師登入：隱藏病患端容器，顯示專業醫師控制台容器
        if (patientContainer) patientContainer.classList.add('hidden');
        if (doctorContainer) {
            doctorContainer.classList.remove('hidden');
            doctorContainer.classList.add('flex');
        }

        document.getElementById('doctor-header-name').textContent = `${currentUser.name} 醫師`;
        document.getElementById('doctor-header-code').textContent = currentUser.doctor_code || 'DR8888';
        document.getElementById('doctor-code-banner').textContent = currentUser.doctor_code || 'DR8888';

        loadDoctorPortalData();
    } else {
        // 🦖 病患登入：顯示病患端手機容器，隱藏醫師端容器
        if (doctorContainer) {
            doctorContainer.classList.add('hidden');
            doctorContainer.classList.remove('flex');
        }
        if (patientContainer) {
            patientContainer.classList.remove('hidden');
            patientContainer.classList.add('flex');
        }

        const patientNameEl = document.getElementById('patient-display-name');
        if (patientNameEl) patientNameEl.textContent = currentUser.name;

        if (currentUser.points !== undefined) state.points = currentUser.points;
        if (currentUser.growth_energy !== undefined) state.growthEnergy = currentUser.growth_energy;

        switchNavView('home');
        loadDashboardData();
        loadPatientDoctorStatus();
        loadMonsterStats();
    }
}

// ----------------- 認證與帳號 Auth (含病患/醫師角色切換 & 示範帳號) -----------------

function selectAuthRole(role) {
    currentAuthRole = role;
    const btnPatient = document.getElementById('btn-role-patient');
    const btnDoctor = document.getElementById('btn-role-doctor');
    
    if (role === 'patient') {
        btnPatient.className = 'flex-1 py-2 rounded-xl text-xs font-black bg-indigo-600 text-white shadow-sm transition-all flex items-center justify-center gap-1';
        btnDoctor.className = 'flex-1 py-2 rounded-xl text-xs font-black text-slate-500 hover:text-slate-800 transition-all flex items-center justify-center gap-1';
    } else {
        btnDoctor.className = 'flex-1 py-2 rounded-xl text-xs font-black bg-blue-600 text-white shadow-sm transition-all flex items-center justify-center gap-1';
        btnPatient.className = 'flex-1 py-2 rounded-xl text-xs font-black text-slate-500 hover:text-slate-800 transition-all flex items-center justify-center gap-1';
    }
}

// 🌟 一鍵登入模範病患
async function loginAsDemoUser() {
    selectAuthRole('patient');
    document.getElementById('input-auth-email').value = 'demo@health.com';
    document.getElementById('input-auth-password').value = '123456';
    
    isRegisterMode = false;
    const fakeEvent = { preventDefault: () => {} };
    await handleAuthSubmit(fakeEvent);
}

// 🌟 一鍵登入示範醫師
async function loginAsDemoDoctor() {
    selectAuthRole('doctor');
    document.getElementById('input-auth-email').value = 'doctor@health.com';
    document.getElementById('input-auth-password').value = '123456';
    
    isRegisterMode = false;
    const fakeEvent = { preventDefault: () => {} };
    await handleAuthSubmit(fakeEvent);
}

function toggleAuthMode(forceMode) {
    if (forceMode !== undefined) isRegisterMode = forceMode;
    else isRegisterMode = !isRegisterMode;

    const title = document.getElementById('auth-modal-title');
    const subtitle = document.getElementById('auth-modal-subtitle');
    const fieldName = document.getElementById('field-auth-name');
    const roleSelector = document.getElementById('auth-role-selector-container');
    const submitBtn = document.getElementById('btn-auth-submit');
    const toggleBtn = document.getElementById('btn-auth-toggle');

    if (isRegisterMode) {
        title.textContent = '建立新帳號';
        subtitle.textContent = '請選擇身分並註冊以開始使用';
        if (fieldName) {
            fieldName.classList.remove('hidden');
            fieldName.style.display = 'block';
        }
        if (roleSelector) {
            roleSelector.classList.remove('hidden');
            roleSelector.classList.add('flex');
        }
        submitBtn.textContent = '註冊並進入系統';
        toggleBtn.textContent = '已有帳號？切換至登入';
    } else {
        title.textContent = '登入健康怪獸';
        subtitle.textContent = '請輸入 Email 與密碼以自動識別身分登入';
        if (fieldName) {
            fieldName.classList.add('hidden');
            fieldName.style.display = 'none';
        }
        if (roleSelector) {
            roleSelector.classList.add('hidden');
            roleSelector.classList.remove('flex');
        }
        submitBtn.textContent = '立即登入';
        toggleBtn.textContent = '還沒有帳號？切換至註冊';
    }
}

async function handleAuthSubmit(e) {
    if (e && e.preventDefault) e.preventDefault();
    const email = document.getElementById('input-auth-email').value.trim();
    const password = document.getElementById('input-auth-password').value;
    const name = document.getElementById('input-auth-name').value.trim();

    const endpoint = isRegisterMode ? '/api/auth/register' : '/api/auth/login';
    const payload = isRegisterMode 
        ? { name, email, password, role: currentAuthRole }
        : { email, password };

    try {
        const res = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const result = await res.json();

        if (result.status === 'success') {
            localStorage.setItem('token', result.token);
            localStorage.setItem('user', JSON.stringify(result.user));
            currentUser = result.user;

            document.getElementById('modal-auth').classList.add('hidden');
            applyUserRoleUI();

            showNotification(result.message, 'success');
        } else {
            showNotification(result.message || '驗證失敗', 'error');
        }
    } catch (err) {
        showNotification('網路連線失敗，請檢查後端服務', 'error');
    }
}

function handleUserLogout() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    currentUser = null;
    const nameEl = document.getElementById('patient-display-name');
    if (nameEl) nameEl.textContent = '訪客';
    
    // 重設容器顯示
    const patientContainer = document.getElementById('patient-app-container');
    const doctorContainer = document.getElementById('doctor-app-container');
    if (patientContainer) {
        patientContainer.classList.remove('hidden');
        patientContainer.classList.add('flex');
    }
    if (doctorContainer) {
        doctorContainer.classList.add('hidden');
        doctorContainer.classList.remove('flex');
    }

    switchNavView('home');
    document.getElementById('modal-auth').classList.remove('hidden');
    showNotification('已成功登出帳號', 'info');
}

async function fetchWithAuth(url, options = {}) {
    const token = localStorage.getItem('token');
    const headers = options.headers || {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    options.headers = headers;

    const res = await fetch(url, options);
    if (res.status === 401) {
        handleUserLogout();
        throw new Error('請先登入');
    }
    return res;
}

// ----------------- 怪獸狀態與 UI (小恐龍/蜥蜴角色) -----------------

function updateMonsterUI() {
    const evolutionStage = Math.floor(state.growthEnergy / 500) + 1;
    const currentLevelEnergy = state.growthEnergy % 500;
    const energyPercent = Math.min(100, Math.round((currentLevelEnergy / 500) * 100));

    document.getElementById('user-points').textContent = state.points;
    document.getElementById('header-monster-level').textContent = `LV.${evolutionStage}`;
    document.getElementById('header-energy-bar').style.width = `${energyPercent}%`;
    document.getElementById('header-energy-text').textContent = `${currentLevelEnergy}/500`;

    const emoji = evolutionStage >= 2 ? '🦖' : '🦎';
    document.getElementById('header-monster-emoji').textContent = emoji;
    document.getElementById('header-monster-status').textContent = '怪獸養成中';
    document.getElementById('header-monster-status').className = 'text-[11px] font-black text-indigo-600';

    const avatarContainer = document.getElementById('monster-emoji-container');
    avatarContainer.textContent = emoji;
    avatarContainer.className = 'animate-bounce';

    const glowEl = document.getElementById('monster-glow');
    glowEl.className = 'absolute inset-0 rounded-full blur-[60px] opacity-20 scale-75 transition-colors duration-1000 bg-indigo-400';

    document.getElementById('stat-glucose').textContent = state.glucose;
    const dispDist = state.distanceM >= 1000
        ? `${roundVal(state.distanceM / 1000, 2)} km`
        : `${Math.round(state.distanceM)} m`;
    document.getElementById('stat-walk').textContent = dispDist;
    document.getElementById('stat-water').textContent = `${state.water}ml`;

    syncUserProgress();
}

async function syncUserProgress() {
    if (!currentUser) return;
    try {
        await fetchWithAuth('/api/user/sync', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                points: state.points,
                growth_energy: state.growthEnergy,
                weight: state.weight
            })
        });
    } catch (e) {
        console.error('同步進度失敗:', e);
    }
}

// 點擊怪獸培育：固定獲得 +20 成長能量
function handleMonsterCultivate() {
    if (!currentUser) {
        document.getElementById('modal-auth').classList.remove('hidden');
        return;
    }

    if (state.points >= 100) {
        state.points -= 100;
        state.growthEnergy += 20;

        updateMonsterUI();
        showNotification('培育成功！成長能量 +20 (扣除 100💎)', 'success');
    } else {
        showNotification('鑽石不足 100💎！請先持續紀錄獲得鑽石獎勵', 'error');
    }
}

// 分頁切換 (養成 vs 健康報告 vs 醫師照護)
function switchNavView(viewName) {
    document.querySelectorAll('.view-panel').forEach(panel => panel.classList.remove('active'));
    const targetPanel = document.getElementById(`view-${viewName}`);
    if (targetPanel) targetPanel.classList.add('active');

    const btnHome = document.getElementById('btn-nav-home');
    const btnReport = document.getElementById('btn-nav-report');
    const btnBattle = document.getElementById('btn-nav-battle');
    const btnDoctor = document.getElementById('btn-nav-doctor');

    if (btnHome) btnHome.className = 'flex flex-col items-center gap-1 transition-all duration-300 text-slate-300';
    if (btnReport) btnReport.className = 'flex flex-col items-center gap-1 transition-all duration-300 text-slate-300';
    if (btnBattle) btnBattle.className = 'flex flex-col items-center gap-1 transition-all duration-300 text-slate-300';
    if (btnDoctor) btnDoctor.className = 'flex flex-col items-center gap-1 transition-all duration-300 text-slate-300';

    if (viewName === 'home' && btnHome) {
        btnHome.className = 'flex flex-col items-center gap-1 transition-all duration-300 text-indigo-600 -translate-y-1';
    } else if (viewName === 'report' && btnReport) {
        btnReport.className = 'flex flex-col items-center gap-1 transition-all duration-300 text-indigo-600 -translate-y-1';
        loadReportData(currentReportDays);
        loadPatientDoctorStatus();
    } else if (viewName === 'battle' && btnBattle) {
        btnBattle.className = 'flex flex-col items-center gap-1 transition-all duration-300 text-indigo-600 -translate-y-1';
        loadMonsterStats();
        loadBattleStages();
    } else if (viewName === 'doctor' && btnDoctor) {
        btnDoctor.className = 'flex flex-col items-center gap-1 transition-all duration-300 text-blue-600 -translate-y-1';
        loadDoctorPortalData();
    }
}

function openModal(id) {
    if (!currentUser) {
        document.getElementById('modal-auth').classList.remove('hidden');
        return;
    }
    if (id === 'modal-logs-history') {
        loadLogsHistoryData();
    }
    document.getElementById(id).classList.remove('hidden');
}

function closeModal(id) {
    document.getElementById(id).classList.add('hidden');
}

// 💧 喝水
function updateWaterGoal() {
    state.weight = Number(document.getElementById('input-weight').value) || 60;
    document.getElementById('water-goal-text').textContent = `建議每日：${state.weight * 30} ml`;
}

function addWaterVal(val) {
    state.currentWaterInput += val;
    document.getElementById('display-water-val').textContent = state.currentWaterInput;
}

async function saveWaterRecord() {
    if (state.currentWaterInput <= 0) {
        showNotification('請先新增飲水量', 'error');
        return;
    }

    const val = state.currentWaterInput;
    state.water += val;
    state.points += Math.floor(val / 10);
    state.growthEnergy += 10;

    await postData('/api/water', { amount: val, note: '補充水分' });

    state.currentWaterInput = 0;
    document.getElementById('display-water-val').textContent = '0';
    closeModal('modal-water');
    updateMonsterUI();
    showNotification(`補充水分成功！獲得 +${Math.floor(val / 10)}💎`, 'success');
}

// 🩸 血糖
function selectGlucoseTag(btn, tag) {
    document.querySelectorAll('#glucose-tag-group .tag-btn').forEach(b => {
        b.className = 'tag-btn px-4 py-2 rounded-full text-xs font-black bg-white border border-slate-200 text-slate-500';
    });
    btn.className = 'tag-btn active px-4 py-2 rounded-full text-xs font-black bg-rose-500 text-white shadow-md';
    state.selectedGlucoseTag = tag;
}

async function saveGlucoseRecord() {
    const val = parseFloat(document.getElementById('input-glucose-num').value);
    if (!val || val <= 0) {
        showNotification('請輸入有效的血糖數值', 'error');
        return;
    }

    state.glucose = val;
    state.points += 50;
    state.growthEnergy += 30;

    const date = document.getElementById('input-glucose-date').value;
    const time = document.getElementById('input-glucose-time').value;

    await postData('/api/glucose', {
        value: val,
        timing: state.selectedGlucoseTag,
        note: `${date} ${time}`
    });

    closeModal('modal-glucose');
    updateMonsterUI();
    showNotification('血糖紀錄成功！ 💎+50', 'success');
}

// 🚶 散步 - GPS 真實距離追蹤
let _walkLastPos = null;      // 上一個 GPS 座標
let _walkDistanceM = 0;       // 本次累計距離(公尺)

// Haversine 公式：計算兩個 GPS 座標間的距離(公尺)
function _haversineDistance(lat1, lon1, lat2, lon2) {
    const R = 6371000; // 地球半徑(公尺)
    const toRad = deg => deg * Math.PI / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2 +
              Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
              Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function toggleWalkSession() {
    const btn = document.getElementById('btn-toggle-walk');
    const idleBox = document.getElementById('walk-idle-box');
    const activeBox = document.getElementById('walk-active-box');
    const statusEl = document.getElementById('walk-gps-status');
    const distEl = document.getElementById('walk-distance-display');

    if (!state.isWalking) {
        // 先確認瀏覽器支援 GPS
        if (!navigator.geolocation) {
            showNotification('此裝置不支援 GPS 定位', 'error');
            return;
        }

        state.isWalking = true;
        _walkLastPos = null;
        _walkDistanceM = 0;
        state.walkStepsSession = 0;

        idleBox.classList.add('hidden');
        activeBox.classList.remove('hidden');
        activeBox.classList.add('flex');
        btn.textContent = '結束散步並儲存';
        btn.className = 'w-full py-6 rounded-[35px] font-black text-xl shadow-xl bg-rose-500 text-white active:scale-95 transition-all';
        statusEl.textContent = 'GPS 定位中...';
        distEl.textContent = '0m';

        // 開始 GPS 監聽
        state.gpsWatchId = navigator.geolocation.watchPosition(
            (pos) => {
                const { latitude: lat, longitude: lon, accuracy } = pos.coords;

                // 精度差於 20 公尺時跳過，避免 GPS 漂移造成假距離
                if (accuracy > 20) {
                    statusEl.textContent = `GPS 訊號弱 (誤差 ${Math.round(accuracy)}m)`;
                    return;
                }

                statusEl.textContent = `GPS 追蹤中 ✓ (精度 ±${Math.round(accuracy)}m)`;

                if (_walkLastPos) {
                    const delta = _haversineDistance(
                        _walkLastPos.lat, _walkLastPos.lon, lat, lon
                    );
                    // 過濾小於 1m 的微小漂移
                    if (delta >= 1) {
                        _walkDistanceM += delta;
                        // 步數估算：平均步距 0.75m
                        state.walkStepsSession = Math.round(_walkDistanceM / 0.75);

                        const displayText = _walkDistanceM >= 1000
                            ? `${roundVal(_walkDistanceM / 1000, 2)} km`
                            : `${Math.round(_walkDistanceM)} m`;
                        distEl.textContent = displayText;
                    }
                }
                _walkLastPos = { lat, lon };
            },
            (err) => {
                const msg = {
                    1: 'GPS 權限被拒絕，請在瀏覽器允許位置存取',
                    2: 'GPS 訊號無法取得，請移至空曠處',
                    3: 'GPS 定位逾時，請重試'
                }[err.code] || 'GPS 發生未知錯誤';
                statusEl.textContent = msg;
                showNotification(msg, 'error');
            },
            {
                enableHighAccuracy: true,  // 使用高精度 GPS
                maximumAge: 0,             // 不使用快取座標
                timeout: 15000
            }
        );

    } else {
        // 結束散步：停止 GPS 監聽
        navigator.geolocation.clearWatch(state.gpsWatchId);

        const finalDistM = Math.round(_walkDistanceM);
        const finalDistKm = roundVal(_walkDistanceM / 1000, 3);
        const finalSteps = state.walkStepsSession;
        const finalCal = roundVal(finalSteps * 0.04, 1);

        state.steps += finalSteps;
        state.points += Math.floor(finalDistM / 10);
        state.growthEnergy += Math.floor(finalDistM / 50);

        postData('/api/walk', {
            steps: finalSteps,
            distance_km: finalDistKm,
            calories_burned: finalCal
        });

        state.isWalking = false;
        _walkLastPos = null;
        idleBox.classList.remove('hidden');
        activeBox.classList.add('hidden');
        activeBox.classList.remove('flex');
        btn.textContent = '開始散步';
        btn.className = 'w-full py-6 rounded-[35px] font-black text-xl shadow-xl bg-indigo-600 text-white active:scale-95 transition-all';

        closeModal('modal-walk');
        updateMonsterUI();
        showNotification(`散步完成 ${finalDistM}m (約 ${finalSteps} 步)！獲得 +${Math.floor(finalDistM / 10)}💎`, 'success');
    }
}

// 📸 AI 食物
function handleFoodImageSelect(evt) {
    const file = evt.target.files[0];
    if (file) {
        state.selectedFoodFile = file;
        const reader = new FileReader();
        reader.onload = (e) => {
            document.getElementById('camera-preview-img').src = e.target.result;
            document.getElementById('camera-preview-box').classList.remove('hidden');
        };
        reader.readAsDataURL(file);
    }
}

async function triggerAiFoodAnalysis() {
    if (!state.selectedFoodFile) {
        showNotification('請先選擇照片', 'error');
        return;
    }

    const formData = new FormData();
    formData.append('image', state.selectedFoodFile);

    document.getElementById('ai-loading-overlay').classList.remove('hidden');

    try {
        const res = await fetchWithAuth('/api/food/analyze', {
            method: 'POST',
            body: formData
        });
        const result = await res.json();
        document.getElementById('ai-loading-overlay').classList.add('hidden');

        if (result.status === 'success') {
            closeModal('modal-camera');
            displayAiFoodResult(result.data);
        } else {
            showNotification('AI 辨識失敗: ' + result.message, 'error');
        }
    } catch (err) {
        document.getElementById('ai-loading-overlay').classList.add('hidden');
        showNotification('AI 辨識連線失敗', 'error');
    }
}

function displayAiFoodResult(data) {
    state.currentAiResult = data;
    renderFoodEditor(data);

    document.getElementById('res-img-photo').src = data.image_url || '/static/uploads/test.jpg';
    document.getElementById('res-food-title').textContent = data.food_name;
    document.getElementById('res-calories-val').textContent = data.calories == null ? '未估算' : `${data.calories} kcal`;
    document.getElementById('res-carbs-val').textContent = data.carbs == null ? '未估算' : `${data.carbs} g`;
    
    document.getElementById('res-fiber-val').textContent = data.fiber == null ? '未估算' : `${data.fiber} g`;
    document.getElementById('res-sugar-val').textContent = data.sugar == null ? '未估算' : `${data.sugar} g`;
    document.getElementById('res-sodium-val').textContent = data.sodium == null ? '未估算' : `${data.sodium} mg`;

    const giTag = document.getElementById('res-gi-tag');
    const gi = data.gi_level || '中';
    giTag.textContent = `GI 升糖指數：${gi}`;
    if (gi.includes('低')) giTag.className = 'inline-block px-4 py-1 rounded-full text-xs font-black bg-emerald-100 text-emerald-800 mb-4';
    else if (gi.includes('高')) giTag.className = 'inline-block px-4 py-1 rounded-full text-xs font-black bg-rose-100 text-rose-800 mb-4';
    else giTag.className = 'inline-block px-4 py-1 rounded-full text-xs font-black bg-amber-100 text-amber-800 mb-4';

    document.getElementById('res-advice-detail').textContent = data.nutrition_advice;

    openModal('modal-food-result');
}

async function confirmSaveFoodLog() {
    if (!state.currentAiResult) return;
    if (state.foodDirty || state.foodBusy) return;

    state.foodBusy = true;
    updateFoodActions();
    try {
        const response = await fetchWithAuth('/api/food', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(state.currentAiResult)});
        const result = await response.json();
        if (!response.ok || result.status !== 'success') throw new Error(result.message || '儲存失敗');
    } catch (error) {
        showNotification(error.message, 'error');
        return;
    } finally {
        state.foodBusy = false;
        updateFoodActions();
    }

    state.points += 30;
    state.growthEnergy += 25;

    closeModal('modal-food-result');
    updateMonsterUI();
    showNotification(`【${state.currentAiResult.food_name}】日誌已儲存！ 💎+30`, 'success');
}

// 載入儀表板資料
async function loadDashboardData() {
    if (!currentUser) return;
    try {
        const res = await fetchWithAuth('/api/dashboard/today');
        const data = await res.json();
        if (data.status === 'success') {
            if (data.user) {
                if (data.user.points !== undefined) state.points = data.user.points;
                if (data.user.growth_energy !== undefined) state.growthEnergy = data.user.growth_energy;
                if (data.user.weight !== undefined) state.weight = data.user.weight;
            }
            if (data.glucose.latest) state.glucose = data.glucose.latest;
            state.water = data.water.current;
            state.steps = data.walk.steps;
            state.distanceM = Math.round((data.walk.distance_km || 0) * 1000);
            updateMonsterUI();
        }
    } catch (e) {
        console.error('載入儀表板失敗:', e);
    }
}

// 載入詳細紀錄列表彈窗內容
async function loadLogsHistoryData() {
    if (!currentUser) return;
    try {
        const res = await fetchWithAuth('/api/history');
        const data = await res.json();
        if (data.status !== 'success') return;

        const listEl = document.getElementById('logs-history-list');
        const allLogs = [
            ...data.glucose.map(g => ({ type: '🩸 血糖', title: `${g.value} mg/dL (${g.timing})`, time: g.created_at })),
            ...data.food.map(f => ({ type: '🥗 飲食', title: `${f.food_name} (${f.calories}kcal | 碳水:${f.carbs}g)`, time: f.created_at })),
            ...data.water.map(w => ({ type: '💧 補水', title: `${w.amount} ml`, time: w.created_at })),
            ...data.walk.map(k => {
                const dm = Math.round((k.distance_km || 0) * 1000);
                const dispD = dm >= 1000 ? `${roundVal(dm / 1000, 2)} km` : `${dm} m`;
                return { type: '🚶 散步', title: `${dispD} (約 ${k.steps} 步)`, time: k.created_at };
            })
        ].sort((a, b) => new Date(b.time) - new Date(a.time));

        if (allLogs.length === 0) {
            listEl.innerHTML = '<p class="text-xs text-slate-400 text-center py-6">尚無個人歷史紀錄</p>';
            return;
        }

        listEl.innerHTML = allLogs.map(item => `
            <div class="flex justify-between items-center bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
                <div>
                    <span class="text-xs font-black text-slate-800">${item.type} · ${item.title}</span>
                </div>
                <span class="text-[10px] text-slate-400">${item.time.substring(5, 16)}</span>
            </div>
        `).join('');

    } catch (e) {
        console.error('載入歷史明細失敗:', e);
    }
}

// 切換報告天數區間
function switchReportDays(days) {
    currentReportDays = days;
    // 更新按鈕樣式
    [7, 30, 90].forEach(d => {
        const btn = document.getElementById(`btn-days-${d}`);
        if (!btn) return;
        btn.className = d === days
            ? 'report-days-btn px-3 py-1 text-xs font-black rounded-xl bg-indigo-600 text-white transition-all'
            : 'report-days-btn px-3 py-1 text-xs font-black rounded-xl text-slate-400 transition-all';
    });
    loadReportData(days);
}

// 載入【健康報告】資料
async function loadReportData(days = currentReportDays) {
    if (!currentUser) return;
    try {
        const res = await fetchWithAuth(`/api/history?days=${days}`);
        const data = await res.json();
        if (data.status !== 'success') return;

        // 1. 血糖趨勢圖
        renderReportGlucoseChart(data.glucose, days);

        // 2. 補水與走路統計圖
        renderReportHabitsChart(data.water, data.walk, days);

        // 3. 近期多維營養總覽
        let totCal = 0, totCarb = 0, totFiber = 0, totSugar = 0, totProtein = 0, totSodium = 0;
        data.food.forEach(f => {
            totCal += f.calories || 0;
            totCarb += f.carbs || 0;
            totFiber += f.fiber || 0;
            totSugar += f.sugar || 0;
            totProtein += f.protein || 0;
            totSodium += f.sodium || 0;
        });

        document.getElementById('rep-nut-cal').textContent = `${roundVal(totCal, 1)} kcal`;
        document.getElementById('rep-nut-carb').textContent = `${roundVal(totCarb, 1)} g`;
        document.getElementById('rep-nut-fiber').textContent = `${roundVal(totFiber, 1)} g`;
        document.getElementById('rep-nut-sugar').textContent = `${roundVal(totSugar, 1)} g`;
        document.getElementById('rep-nut-protein').textContent = `${roundVal(totProtein, 1)} g`;
        document.getElementById('rep-nut-sodium').textContent = `${roundVal(totSodium, 1)} mg`;

    } catch (e) {
        console.error('載入報告失敗:', e);
    }
}

function renderReportGlucoseChart(glucoseLogs, days) {
    const ctx = document.getElementById('chart-report-glucose').getContext('2d');
    if (reportGlucoseChart) reportGlucoseChart.destroy();

    if (!glucoseLogs || glucoseLogs.length === 0) {
        reportGlucoseChart = null;
        return;
    }

    // ── 7 日：保持原始逐筆顯示 ──
    if (days <= 7) {
        const sorted = [...glucoseLogs].reverse();
        reportGlucoseChart = new Chart(ctx, {
            type: 'line',
            data: {
                labels: sorted.map(l => l.created_at.substring(5, 16)),
                datasets: [{
                    label: '血糖 (mg/dL)',
                    data: sorted.map(l => l.value),
                    borderColor: '#ef4444',
                    backgroundColor: 'rgba(239, 68, 68, 0.1)',
                    borderWidth: 3, fill: true, tension: 0.35,
                    pointRadius: 4, pointBackgroundColor: '#ef4444'
                }]
            },
            options: {
                responsive: true, maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    y: { grid: { color: 'rgba(0,0,0,0.05)' }, ticks: { font: { size: 10 } } },
                    x: { grid: { display: false }, ticks: { font: { size: 10 } } }
                }
            }
        });
        return;
    }

    // ── 30日/90日：按日分組後再依區間計算平均高點與平均低點 ──
    const groupDays = days <= 30 ? 3 : 7;
    const groupLabel = days <= 30 ? '每3日' : '每週';

    // 先彙整每天所有血糖值
    const dayMap = {};
    glucoseLogs.forEach(l => {
        const d = l.log_date || l.created_at.substring(0, 10);
        if (!dayMap[d]) dayMap[d] = [];
        dayMap[d].push(l.value);
    });

    const sortedDays = Object.keys(dayMap).sort();
    const grouped = [];
    for (let i = 0; i < sortedDays.length; i += groupDays) {
        const chunk = sortedDays.slice(i, i + groupDays);
        const vals = chunk.flatMap(d => dayMap[d]);
        vals.sort((a, b) => a - b);

        // 取前1/3為低點組、後1/3為高點組，計算各自平均
        const third = Math.max(1, Math.floor(vals.length / 3));
        const avgLow  = roundVal(vals.slice(0, third).reduce((a, b) => a + b, 0) / third, 1);
        const avgHigh = roundVal(vals.slice(-third).reduce((a, b) => a + b, 0) / third, 1);

        const label = chunk.length === 1
            ? chunk[0].substring(5)
            : `${chunk[0].substring(5)}~${chunk[chunk.length-1].substring(5)}`;
        grouped.push({ label, avgHigh, avgLow });
    }

    reportGlucoseChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: grouped.map(g => g.label),
            datasets: [
                {
                    label: '平均高點',
                    data: grouped.map(g => g.avgHigh),
                    borderColor: '#ef4444',
                    backgroundColor: 'rgba(239, 68, 68, 0.15)',
                    borderWidth: 2.5, fill: '+1', tension: 0.35,
                    pointRadius: 3, pointBackgroundColor: '#ef4444'
                },
                {
                    label: '平均低點',
                    data: grouped.map(g => g.avgLow),
                    borderColor: '#3b82f6',
                    backgroundColor: 'rgba(59, 130, 246, 0.08)',
                    borderWidth: 2, fill: false, tension: 0.35,
                    pointRadius: 3, pointBackgroundColor: '#3b82f6'
                }
            ]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: true,
                    position: 'top',
                    labels: { font: { size: 10 }, boxWidth: 12, padding: 8 }
                },
                tooltip: {
                    callbacks: {
                        title: items => `${items[0].label} (${groupLabel}平均)`,
                        label: item => `${item.dataset.label}：${item.raw} mg/dL`
                    }
                }
            },
            scales: {
                y: { grid: { color: 'rgba(0,0,0,0.05)' }, ticks: { font: { size: 10 } } },
                x: { grid: { display: false }, ticks: { font: { size: 9 }, maxRotation: 45 } }
            }
        }
    });
}

function renderReportHabitsChart(waterLogs, walkLogs, days) {
    const ctx = document.getElementById('chart-report-habits').getContext('2d');
    if (reportHabitsChart) reportHabitsChart.destroy();

    // 決定分組區間
    const groupDays = days <= 7 ? 1 : days <= 30 ? 3 : 7;

    // 按日期彙總喝水 & 散步
    const waterMap = {};
    waterLogs.forEach(w => {
        waterMap[w.log_date] = (waterMap[w.log_date] || 0) + w.amount;
    });
    const walkMap = {};
    walkLogs.forEach(k => {
        walkMap[k.log_date] = (walkMap[k.log_date] || 0) + Math.round((k.distance_km || 0) * 1000);
    });

    // 取所有涉及的日期，排序
    const allDates = Array.from(new Set([...Object.keys(waterMap), ...Object.keys(walkMap)])).sort();

    if (allDates.length === 0) return;

    // 分組
    const grouped = [];
    for (let i = 0; i < allDates.length; i += groupDays) {
        const chunk = allDates.slice(i, i + groupDays);
        const wTotal = chunk.reduce((s, d) => s + (waterMap[d] || 0), 0);
        const kTotal = chunk.reduce((s, d) => s + (walkMap[d] || 0), 0);
        const label = chunk.length === 1
            ? chunk[0].substring(5)
            : `${chunk[0].substring(5)}~${chunk[chunk.length - 1].substring(5)}`;
        grouped.push({ label, water: Math.round(wTotal / chunk.length), walk: Math.round(kTotal / chunk.length) });
    }

    reportHabitsChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: grouped.map(g => g.label),
            datasets: [
                { label: '喝水 (ml)', data: grouped.map(g => g.water), backgroundColor: 'rgba(6, 182, 212, 0.75)', borderRadius: 6, yAxisID: 'y' },
                { label: '散步 (m)', data: grouped.map(g => g.walk), backgroundColor: 'rgba(59, 130, 246, 0.75)', borderRadius: 6, yAxisID: 'y1' }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                tooltip: {
                    callbacks: {
                        label: item => item.dataset.label.includes('喝水')
                            ? `平均喝水：${item.raw} ml`
                            : `平均散步：${item.raw} m`
                    }
                }
            },
            scales: {
                y:  { type: 'linear', position: 'left',  grid: { color: 'rgba(0,0,0,0.05)' }, ticks: { font: { size: 9 } } },
                y1: { type: 'linear', position: 'right', grid: { display: false },             ticks: { font: { size: 9 } } },
                x:  { grid: { display: false }, ticks: { font: { size: 9 }, maxRotation: 45 } }
            }
        }
    });
}

async function postData(url, payload) {
    try {
        const res = await fetchWithAuth(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        return await res.json();
    } catch (e) {
        console.error('POST Error:', e);
    }
}

function showNotification(msg, type = 'info') {
    const area = document.getElementById('notification-area');
    const item = document.createElement('div');
    item.className = `p-4 rounded-2xl font-black text-xs text-white shadow-xl animate-in slide-in-from-top duration-300 pointer-events-auto flex items-center justify-between ${
        type === 'error' ? 'bg-rose-500' : 'bg-indigo-600'
    }`;
    item.innerHTML = `<span>${msg}</span>`;

    area.appendChild(item);
    setTimeout(() => {
        item.style.opacity = '0';
        setTimeout(() => item.remove(), 300);
    }, 4000);
}

function roundVal(num, decimals) {
    return Math.round(num * Math.pow(10, decimals)) / Math.pow(10, decimals);
}

// ==========================================
// 👨‍⚕️ 醫病綁定 (病患端) 邏輯
// ==========================================

async function loadPatientDoctorStatus() {
    if (!currentUser || currentUser.role !== 'patient') return;
    try {
        const res = await fetchWithAuth('/api/doctor/status');
        const data = await res.json();
        if (data.status !== 'success') return;

        state.doctorBinding = data.doctor;
        state.doctorAdvices = data.advices || [];

        const cardContent = document.getElementById('patient-doctor-status-content');
        const btnManage = document.getElementById('btn-manage-doctor');
        if (!cardContent || !btnManage) return;

        if (data.is_bound && data.doctor) {
            btnManage.textContent = '管理綁定';
            btnManage.className = 'text-xs font-bold bg-white text-indigo-700 px-3 py-1 rounded-xl shadow-sm hover:bg-blue-50 transition-all';
            
            const latestAdvice = data.advices && data.advices.length > 0 ? data.advices[0].content : '醫師尚未發送新醫囑';
            const adviceTime = data.advices && data.advices.length > 0 ? ` (${data.advices[0].created_at.substring(5, 16)})` : '';

            cardContent.innerHTML = `
                <div class="flex items-center gap-2 mb-1.5">
                    <span class="text-sm font-black">👨‍⚕️ ${data.doctor.doctor_name} 醫師</span>
                    <span class="text-[10px] bg-white/25 px-2 py-0.5 rounded-full font-mono">${data.doctor.doctor_code}</span>
                </div>
                <div class="bg-white/10 p-2.5 rounded-2xl border border-white/20 text-xs">
                    <p class="text-white font-black text-[11px] mb-0.5">💬 最新醫囑叮嚀${adviceTime}：</p>
                    <p class="text-blue-100 font-medium leading-relaxed">${latestAdvice}</p>
                </div>
            `;
        } else {
            btnManage.textContent = '立即綁定';
            btnManage.className = 'text-xs font-bold bg-white text-indigo-700 px-3 py-1 rounded-xl shadow-sm hover:bg-blue-50 transition-all';
            cardContent.innerHTML = `
                <p class="text-sm font-black mb-1">尚未綁定主治醫師</p>
                <p class="text-xs text-blue-100 leading-relaxed font-medium">輸入醫師專屬 6 碼代碼，即可授權醫師即時關懷您的血糖與飲食狀況！</p>
            `;
        }
    } catch (e) {
        console.error('載入病患綁定狀態失敗:', e);
    }
}

function openDoctorBindModal() {
    if (!currentUser) return;
    const currentInfoBox = document.getElementById('doctor-bind-current-info');
    const docCodeInput = document.getElementById('input-doctor-code');
    docCodeInput.value = '';

    if (state.doctorBinding) {
        currentInfoBox.classList.remove('hidden');
        document.getElementById('bind-info-doc-name').textContent = `${state.doctorBinding.doctor_name} 醫師 (${state.doctorBinding.doctor_code})`;
        document.getElementById('bind-info-doc-time').textContent = `授權綁定時間：${state.doctorBinding.created_at.substring(0, 16)}`;
    } else {
        currentInfoBox.classList.add('hidden');
    }

    openModal('modal-doctor-bind');
}

async function handleBindDoctorSubmit() {
    const code = document.getElementById('input-doctor-code').value.trim().toUpperCase();
    if (!code) {
        showNotification('請輸入醫師專屬 6 碼代碼', 'error');
        return;
    }

    try {
        const res = await fetchWithAuth('/api/doctor/bind', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ doctor_code: code })
        });
        const result = await res.json();

        if (result.status === 'success') {
            closeModal('modal-doctor-bind');
            showNotification(result.message, 'success');
            loadPatientDoctorStatus();
        } else {
            showNotification(result.message || '綁定失敗', 'error');
        }
    } catch (e) {
        showNotification('網路連線異常，請稍後再試', 'error');
    }
}

async function handleUnbindDoctor() {
    if (!confirm('確定要解除與此醫師之授權嗎？解除後醫師將無法再查看您的健康紀錄。')) return;

    try {
        const res = await fetchWithAuth('/api/doctor/unbind', { method: 'POST' });
        const result = await res.json();
        if (result.status === 'success') {
            closeModal('modal-doctor-bind');
            showNotification(result.message, 'info');
            state.doctorBinding = null;
            loadPatientDoctorStatus();
        }
    } catch (e) {
        showNotification('解除綁定失敗', 'error');
    }
}

// ==========================================
// 👨‍⚕️ 專業醫師端 (Doctor Portal) 邏輯
// ==========================================

function copyDoctorCode() {
    if (!currentUser || !currentUser.doctor_code) return;
    navigator.clipboard.writeText(currentUser.doctor_code);
    showNotification(`已複製醫師代碼【${currentUser.doctor_code}】！請告知病患進行綁定`, 'success');
}

async function loadDoctorPortalData() {
    if (!currentUser || currentUser.role !== 'doctor') return;
    
    const docNameEl = document.getElementById('doctor-header-name');
    const docCodeEl = document.getElementById('doctor-header-code');
    const docBannerEl = document.getElementById('doctor-code-banner');
    if (docNameEl) docNameEl.textContent = `${currentUser.name} 醫師`;
    if (docCodeEl) docCodeEl.textContent = currentUser.doctor_code || 'DR8888';
    if (docBannerEl) docBannerEl.textContent = currentUser.doctor_code || 'DR8888';

    try {
        const res = await fetchWithAuth('/api/doctor/patients');
        const data = await res.json();
        if (data.status !== 'success') return;

        doctorPatientsList = data.patients || [];
        
        const countEl = document.getElementById('doctor-stat-patient-count');
        if (countEl) countEl.textContent = `${doctorPatientsList.length} 位`;

        // 計算異常警示人數
        const alertCount = doctorPatientsList.filter(p => p.risk_level === 'danger' || p.risk_level === 'warning').length;
        const alertEl = document.getElementById('doctor-stat-alert-count');
        if (alertEl) alertEl.textContent = `${alertCount} 位`;

        renderDoctorPatientCards(doctorPatientsList);
    } catch (e) {
        console.error('載入醫師控制台失敗:', e);
    }
}

function filterPatientList() {
    const q = document.getElementById('input-patient-search').value.trim().toLowerCase();
    if (!q) {
        renderDoctorPatientCards(doctorPatientsList);
        return;
    }
    const filtered = doctorPatientsList.filter(p => 
        (p.name && p.name.toLowerCase().includes(q)) || 
        (p.email && p.email.toLowerCase().includes(q))
    );
    renderDoctorPatientCards(filtered);
}

function renderDoctorPatientCards(patients) {
    const listEl = document.getElementById('doctor-patient-list');
    if (!patients || patients.length === 0) {
        listEl.innerHTML = `
            <div class="bg-white p-8 rounded-[32px] text-center border border-slate-100 shadow-sm">
                <i data-lucide="user-x" class="w-10 h-10 text-slate-300 mx-auto mb-2"></i>
                <p class="text-sm font-black text-slate-700">目前尚無病患綁定</p>
                <p class="text-xs text-slate-400 mt-1">請將上方【醫師代碼】提供給病患，病患於健康報告輸入後即可即時監控！</p>
            </div>
        `;
        lucide.createIcons();
        return;
    }

    listEl.innerHTML = patients.map(p => {
        // 風險標籤
        let riskBadge = '<span class="text-[10px] font-black px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">狀態穩定</span>';
        let borderClass = 'border-slate-100';
        if (p.risk_level === 'danger') {
            riskBadge = '<span class="text-[10px] font-black px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 animate-pulse">⚠️ 血糖異常</span>';
            borderClass = 'border-rose-200 bg-rose-50/20';
        } else if (p.risk_level === 'warning') {
            riskBadge = '<span class="text-[10px] font-black px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800">需注意</span>';
            borderClass = 'border-amber-200';
        }

        const latestG = p.latest_glucose ? `${p.latest_glucose} mg/dL` : '今日未量';
        const avg7d = p.avg_glucose_7d ? `${p.avg_glucose_7d} mg/dL` : '無';
        const latestAdviceText = p.latest_advice ? p.latest_advice.content : '尚未給予叮嚀';

        return `
            <div class="bg-white p-5 rounded-[30px] border ${borderClass} shadow-sm hover:shadow-md transition-all cursor-pointer active:scale-[0.99]" onclick="openDoctorPatientDetailModal(${p.id})">
                <div class="flex justify-between items-start mb-3">
                    <div>
                        <div class="flex items-center gap-2">
                            <h4 class="text-base font-black text-indigo-950">${p.name}</h4>
                            ${riskBadge}
                        </div>
                        <p class="text-[11px] text-slate-400 font-bold mt-0.5">${p.email} · 體重 ${p.weight || 60}kg</p>
                    </div>
                    <button class="text-xs bg-indigo-50 text-indigo-600 px-3 py-1.5 rounded-xl font-black hover:bg-indigo-600 hover:text-white transition-all shrink-0">
                        查看病歷
                    </button>
                </div>

                <!-- 核心健康指標 Grid -->
                <div class="grid grid-cols-3 gap-2 bg-slate-50 p-3 rounded-2xl border border-slate-100 mb-3 text-center">
                    <div>
                        <span class="text-[9px] font-black text-slate-400 uppercase block">今日最新血糖</span>
                        <strong class="text-xs font-black ${p.latest_glucose > 180 ? 'text-rose-600' : 'text-slate-800'}">${latestG}</strong>
                    </div>
                    <div>
                        <span class="text-[9px] font-black text-slate-400 uppercase block">7日均值</span>
                        <strong class="text-xs font-black text-slate-800">${avg7d}</strong>
                    </div>
                    <div>
                        <span class="text-[9px] font-black text-slate-400 uppercase block">今日步數 / 水量</span>
                        <strong class="text-xs font-black text-slate-800">${p.today_steps}步 / ${p.today_water}ml</strong>
                    </div>
                </div>

                <!-- 最新醫囑叮嚀預覽 -->
                <div class="flex items-center gap-1.5 text-[11px] text-slate-500 truncate bg-blue-50/50 px-3 py-1.5 rounded-xl">
                    <i data-lucide="message-square" class="w-3.5 h-3.5 text-blue-600 shrink-0"></i>
                    <span class="truncate"><strong>最新叮嚀：</strong>${latestAdviceText}</span>
                </div>
            </div>
        `;
    }).join('');

    lucide.createIcons();
}

let currentDoctorPatientDays = 30; // 醫師端目前檢視之天數區間

// 切換醫師端病患圖表天數區間 (7 / 30 / 90)
function switchDoctorReportDays(days) {
    currentDoctorPatientDays = days;
    [7, 30, 90].forEach(d => {
        const btn = document.getElementById(`btn-doc-days-${d}`);
        if (!btn) return;
        btn.className = d === days
            ? 'doc-report-days-btn px-2.5 py-1 text-[11px] font-black rounded-xl bg-blue-600 text-white transition-all shadow-sm'
            : 'doc-report-days-btn px-2.5 py-1 text-[11px] font-black rounded-xl text-slate-400 hover:text-slate-700 transition-all';
    });

    if (currentViewingPatientId) {
        openDoctorPatientDetailModal(currentViewingPatientId, days);
    }
}

// 開啟特定病患詳細視圖 (支援 7 / 30 / 90 天區間)
async function openDoctorPatientDetailModal(patientId, days = currentDoctorPatientDays) {
    currentViewingPatientId = patientId;
    currentDoctorPatientDays = days;
    openModal('modal-patient-detail');

    // 同步更新按鈕選取樣式
    [7, 30, 90].forEach(d => {
        const btn = document.getElementById(`btn-doc-days-${d}`);
        if (!btn) return;
        btn.className = d === days
            ? 'doc-report-days-btn px-2.5 py-1 text-[11px] font-black rounded-xl bg-blue-600 text-white transition-all shadow-sm'
            : 'doc-report-days-btn px-2.5 py-1 text-[11px] font-black rounded-xl text-slate-400 hover:text-slate-700 transition-all';
    });

    try {
        const res = await fetchWithAuth(`/api/doctor/patient/${patientId}/detail?days=${days}`);
        const data = await res.json();
        if (data.status !== 'success') {
            showNotification(data.message || '讀取失敗', 'error');
            return;
        }

        const patient = data.patient;
        document.getElementById('modal-patient-name').textContent = patient.name;
        document.getElementById('modal-patient-meta').textContent = `Email: ${patient.email} · 體重: ${patient.weight || 60}kg · 檢視近 ${days} 日數據`;

        // 渲染 7/30/90 天圖表
        renderDoctorPatientGlucoseChart(data.glucose, days);

        // 生活習慣計算 (近 N 天平均)
        if (data.water && data.water.length > 0) {
            const sumWater = data.water.reduce((s, w) => s + w.amount, 0);
            const avgWater = Math.round(sumWater / Math.max(1, new Set(data.water.map(w => w.log_date)).size));
            document.getElementById('modal-patient-water').textContent = `平均 ${avgWater} ml/日`;
        } else {
            document.getElementById('modal-patient-water').textContent = `尚無紀錄`;
        }

        if (data.walk && data.walk.length > 0) {
            const sumSteps = data.walk.reduce((s, k) => s + k.steps, 0);
            const avgSteps = Math.round(sumSteps / Math.max(1, new Set(data.walk.map(k => k.log_date)).size));
            document.getElementById('modal-patient-walk').textContent = `平均 ${avgSteps} 步/日`;
        } else {
            document.getElementById('modal-patient-walk').textContent = `尚無紀錄`;
        }

        // 飲食明細清單
        const foodListEl = document.getElementById('modal-patient-food-list');
        if (data.food && data.food.length > 0) {
            foodListEl.innerHTML = data.food.slice(0, 6).map(f => `
                <div class="flex justify-between items-center bg-white p-2.5 rounded-xl border border-slate-100 text-xs">
                    <div>
                        <strong class="font-black text-slate-800 block">${f.food_name}</strong>
                        <span class="text-[10px] text-slate-400">${f.calories} kcal · 碳水 ${f.carbs}g · 纖維 ${f.fiber || 0}g</span>
                    </div>
                    <span class="text-[10px] font-black px-2 py-0.5 rounded-lg ${f.gi_level === '低' ? 'bg-emerald-100 text-emerald-800' : f.gi_level === '高' ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'}">
                        GI ${f.gi_level || '中'}
                    </span>
                </div>
            `).join('');
        } else {
            foodListEl.innerHTML = `<p class="text-xs text-slate-400 text-center py-4">尚無近期飲食紀錄</p>`;
        }

        // 歷史醫囑清單
        renderDoctorAdviceHistory(data.advices);
        doctorDailyData = data.all_lifestyle || data;
        renderDoctorGlucoseRows(data.all_glucose || data.glucose);

    } catch (e) {
        console.error('載入病患詳情失敗:', e);
    }
}

function renderDoctorPatientGlucoseChart(glucoseLogs, days = 30) {
    const ctx = document.getElementById('chart-doctor-patient-glucose').getContext('2d');
    if (doctorPatientGlucoseChart) doctorPatientGlucoseChart.destroy();

    if (!glucoseLogs || glucoseLogs.length === 0) {
        doctorPatientGlucoseChart = null;
        return;
    }

    // ── 7 日：逐筆顯示詳細時間戳 ──
    if (days <= 7) {
        const sorted = [...glucoseLogs].reverse();
        doctorPatientGlucoseChart = new Chart(ctx, {
            type: 'line',
            data: {
                labels: sorted.map(l => l.created_at.substring(5, 16)),
                datasets: [{
                    label: '血糖 (mg/dL)',
                    data: sorted.map(l => l.value),
                    borderColor: '#2563eb',
                    backgroundColor: 'rgba(37, 99, 235, 0.1)',
                    borderWidth: 2.5,
                    fill: true,
                    tension: 0.35,
                    pointRadius: 4,
                    pointBackgroundColor: sorted.map(l => l.value > 180 ? '#ef4444' : l.value < 70 ? '#f59e0b' : '#2563eb')
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false }
                },
                scales: {
                    y: { grid: { color: 'rgba(0,0,0,0.05)' }, ticks: { font: { size: 9 } } },
                    x: { grid: { display: false }, ticks: { font: { size: 8 }, maxTicksLimit: 8 } }
                }
            }
        });
        return;
    }

    // ── 30日/90日：智慧區間分組平均高點與平均低點（同病患端專業報告） ──
    const groupDays = days <= 30 ? 3 : 7;
    const groupLabel = days <= 30 ? '每3日' : '每週';

    const dayMap = {};
    glucoseLogs.forEach(l => {
        const d = l.log_date || l.created_at.substring(0, 10);
        if (!dayMap[d]) dayMap[d] = [];
        dayMap[d].push(l.value);
    });

    const sortedDays = Object.keys(dayMap).sort();
    const grouped = [];
    for (let i = 0; i < sortedDays.length; i += groupDays) {
        const chunk = sortedDays.slice(i, i + groupDays);
        const vals = chunk.flatMap(d => dayMap[d]);
        vals.sort((a, b) => a - b);

        const third = Math.max(1, Math.floor(vals.length / 3));
        const avgLow = roundVal(vals.slice(0, third).reduce((a, b) => a + b, 0) / third, 1);
        const avgHigh = roundVal(vals.slice(-third).reduce((a, b) => a + b, 0) / third, 1);

        const label = chunk.length === 1
            ? chunk[0].substring(5)
            : `${chunk[0].substring(5)}~${chunk[chunk.length - 1].substring(5)}`;
        grouped.push({ label, avgHigh, avgLow });
    }

    doctorPatientGlucoseChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: grouped.map(g => g.label),
            datasets: [
                {
                    label: '平均高點 (高血糖)',
                    data: grouped.map(g => g.avgHigh),
                    borderColor: '#ef4444',
                    backgroundColor: 'rgba(239, 68, 68, 0.12)',
                    borderWidth: 2.5,
                    fill: '+1',
                    tension: 0.35,
                    pointRadius: 3,
                    pointBackgroundColor: '#ef4444'
                },
                {
                    label: '平均低點 (基礎血糖)',
                    data: grouped.map(g => g.avgLow),
                    borderColor: '#3b82f6',
                    backgroundColor: 'rgba(59, 130, 246, 0.08)',
                    borderWidth: 2,
                    fill: false,
                    tension: 0.35,
                    pointRadius: 3,
                    pointBackgroundColor: '#3b82f6'
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: true,
                    position: 'top',
                    labels: { font: { size: 10 }, boxWidth: 10, padding: 6 }
                },
                tooltip: {
                    callbacks: {
                        title: items => `${items[0].label} (${groupLabel}平均)`,
                        label: item => `${item.dataset.label}：${item.raw} mg/dL`
                    }
                }
            },
            scales: {
                y: { grid: { color: 'rgba(0,0,0,0.05)' }, ticks: { font: { size: 9 } } },
                x: { grid: { display: false }, ticks: { font: { size: 8 }, maxRotation: 45 } }
            }
        }
    });
}

function renderDoctorAdviceHistory(advices) {
    const historyEl = document.getElementById('modal-patient-advice-history');
    if (!advices || advices.length === 0) {
        historyEl.innerHTML = `<p class="text-[11px] text-slate-400 text-center py-2">尚無歷史醫囑紀錄</p>`;
        return;
    }

    historyEl.innerHTML = advices.map(a => `
        <div class="bg-slate-50 p-3 rounded-2xl border border-slate-100 text-xs">
            <p class="font-medium text-slate-700 leading-relaxed">${a.content}</p>
            <span class="text-[9px] text-slate-400 block mt-1 text-right">${a.created_at.substring(0, 16)}</span>
        </div>
    `).join('');
}

async function submitDoctorAdvice() {
    if (!currentViewingPatientId) return;
    const input = document.getElementById('input-doctor-advice-text');
    const content = input.value.trim();

    if (!content) {
        showNotification('請輸入醫囑叮嚀內容', 'error');
        return;
    }

    try {
        const res = await fetchWithAuth(`/api/doctor/patient/${currentViewingPatientId}/advice`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ content })
        });
        const result = await res.json();

        if (result.status === 'success') {
            showNotification('醫囑已成功發送給病患！', 'success');
            input.value = '';
            // 重新整理詳細視圖中的歷史醫囑
            openDoctorPatientDetailModal(currentViewingPatientId);
            loadDoctorPortalData();
        } else {
            showNotification(result.message || '發送失敗', 'error');
        }
    } catch (e) {
        showNotification('網路連線失敗', 'error');
    }
}


// =========================================================================
// ⚔️ 戰鬥系統相關功能
// =========================================================================

// 載入怪獸戰鬥數值
async function loadMonsterStats() {
    if (!currentUser) return;
    try {
        const res = await fetchWithAuth('/api/monster/stats');
        const data = await res.json();
        if (data.status === 'success') {
            monsterStats = data.stats;
            updateBattleStatsUI();
        }
    } catch (e) {
        console.error('載入怪獸戰鬥數值失敗:', e);
    }
}

// 更新戰鬥數值 UI
function updateBattleStatsUI() {
    if (!monsterStats) return;

    document.getElementById('battle-total-count').textContent = monsterStats.total_battles;
    document.getElementById('battle-win-count').textContent = monsterStats.total_wins;

    const statsConfig = ['hp', 'atk', 'def', 'spd', 'crt', 'crt_dmg'];
    statsConfig.forEach(stat => {
        const valEl = document.getElementById(`stat-val-${stat}`);
        const lvlEl = document.getElementById(`stat-lvl-${stat}`);
        const costEl = document.getElementById(`stat-cost-${stat}`);

        if (valEl) {
            let val = monsterStats[stat];
            if (stat === 'crt' || stat === 'crt_dmg') val = val + '%';
            valEl.textContent = val;
        }
        if (lvlEl) {
            lvlEl.textContent = 'Lv.' + monsterStats[stat + '_level'];
        }
        if (costEl) {
            // 基本訓練成本 = 50 + (level - 1) * 30
            const cost = monsterStats[stat + '_level'] * 80;
            costEl.textContent = cost;
        }
    });
}

// 訓練怪獸數值
async function trainMonsterStat(statName) {
    if (!currentUser) return;
    try {
        const res = await fetchWithAuth('/api/monster/train', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ stat: statName })
        });
        const data = await res.json();
        if (data.status === 'success') {
            monsterStats = data.stats;
            if (data.points !== undefined) state.points = data.points;
            updateBattleStatsUI();
            updateMonsterUI();
            showNotification(data.message, 'success');
            // 更新上方鑽石 UI
            loadDashboardData(); 
        } else {
            showNotification(data.message || '訓練失敗', 'error');
        }
    } catch (e) {
        console.error('訓練失敗:', e);
        showNotification('訓練連線失敗', 'error');
    }
}

// 載入關卡列表
async function loadBattleStages() {
    if (!currentUser) return;
    try {
        const res = await fetchWithAuth('/api/battle/stages');
        const data = await res.json();
        if (data.status === 'success') {
            battleStages = data.stages;
            renderStageGrid(battleStages, data.max_stage_cleared);
        }
    } catch (e) {
        console.error('載入關卡列表失敗:', e);
    }
}

// 渲染關卡網格
function renderStageGrid(stages, maxCleared) {
    const container = document.getElementById('stage-grid-container');
    if (!container) return;

    container.innerHTML = stages.map(stage => {
        const isLocked = !stage.unlocked;
        const isCleared = stage.cleared;
        const isCurrent = stage.id === maxCleared + 1;
        
        let borderClass = 'border-slate-100';
        let statusBadge = '';
        let clickHandler = '';

        if (isLocked) {
            statusBadge = '<span class="text-[10px] font-black bg-slate-200 text-slate-500 px-1.5 py-0.5 rounded-md">🔒 未解鎖</span>';
        } else if (isCleared) {
            borderClass = 'border-emerald-200 shadow-emerald-100';
            statusBadge = '<span class="text-[10px] font-black bg-emerald-100 text-emerald-600 px-1.5 py-0.5 rounded-md">✅ 已通關</span>';
            clickHandler = `onclick="startBattle(${stage.id})"`;
        } else if (isCurrent) {
            borderClass = 'border-indigo-400 shadow-indigo-200 ring-2 ring-indigo-100';
            statusBadge = '<span class="text-[10px] font-black bg-indigo-100 text-indigo-600 px-1.5 py-0.5 rounded-md animate-pulse">⚔️ 挑戰中</span>';
            clickHandler = `onclick="startBattle(${stage.id})"`;
        }

        const enemyVisual = renderCreatureVisual(stage.enemy_emoji, stage.enemy_image, 'text-4xl w-12 h-12');

        return `
            <div class="stage-card ${isLocked ? 'locked' : 'cursor-pointer'} bg-slate-50 p-3 rounded-2xl border-2 ${borderClass} relative flex flex-col gap-2" ${clickHandler}>
                <div class="flex justify-between items-start">
                    <h3 class="text-xs font-black text-slate-800 break-words w-full">${stage.name}</h3>
                </div>
                <div class="flex items-center gap-2">
                    <div class="w-12 h-12 bg-white rounded-xl shadow-sm flex items-center justify-center shrink-0 border border-slate-100">
                        ${enemyVisual}
                    </div>
                    <div>
                        <div class="text-[10px] font-black text-slate-500">${stage.enemy_name}</div>
                        <div class="text-[9px] text-rose-500 font-bold mt-0.5 flex items-center gap-1">❤️ ${stage.hp} | ⚔️ ${stage.atk}</div>
                    </div>
                </div>
                <div class="flex items-center justify-between mt-1">
                    ${isCleared ? `
                        <div class="flex items-center gap-1 text-[9px] font-bold text-slate-400 bg-slate-100 px-2 py-1 rounded-lg border border-slate-200/60">
                            <span>首通已領取</span>
                        </div>
                    ` : `
                        <div class="flex items-center gap-1 text-[9px] font-black text-indigo-600 bg-indigo-50 px-2 py-1 rounded-lg border border-indigo-100">
                            <span class="text-indigo-400 font-bold">首通:</span>
                            <span>💎${stage.reward_diamonds}</span>
                            <span>⚡${stage.reward_energy}</span>
                        </div>
                    `}
                    ${statusBadge}
                </div>
            </div>
        `;
    }).join('');
}

// 開始戰鬥
async function startBattle(stageId) {
    if (!currentUser) return;
    try {
        const res = await fetchWithAuth('/api/battle/start', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ stage_id: stageId })
        });
        const data = await res.json();
        if (data.status === 'success') {
            const battle = data.battle;
            
            // Setup Modal UI
            const modal = document.getElementById('modal-battle');
            modal.classList.remove('hidden');
            
            // Player visual
            document.getElementById('battle-player-visual').innerHTML = renderCreatureVisual(battle.player.emoji, battle.player.image, 'text-6xl w-20 h-20');
            document.getElementById('battle-player-name').textContent = battle.player.name;
            document.getElementById('battle-player-hp-bar').style.width = '100%';
            document.getElementById('battle-player-hp-text').textContent = `${battle.player.max_hp} / ${battle.player.max_hp}`;
            
            // Enemy visual
            document.getElementById('battle-enemy-visual').innerHTML = renderCreatureVisual(battle.enemy.emoji, battle.enemy.image, 'text-6xl w-20 h-20');
            document.getElementById('battle-enemy-name').textContent = battle.enemy.name;
            document.getElementById('battle-enemy-hp-bar').style.width = '100%';
            document.getElementById('battle-enemy-hp-text').textContent = `${battle.enemy.max_hp} / ${battle.enemy.max_hp}`;

            // Reset Result and Log
            document.getElementById('battle-result-area').classList.add('hidden');
            document.getElementById('battle-log-area').innerHTML = '';

            // Run Animation
            animateBattleLog(battle);
        } else {
            showNotification(data.message || '戰鬥發起失敗', 'error');
        }
    } catch (e) {
        console.error('戰鬥失敗:', e);
        showNotification('戰鬥連線失敗', 'error');
    }
}

// 動畫播放戰鬥過程
function animateBattleLog(battleData) {
    const logArea = document.getElementById('battle-log-area');
    const logs = battleData.log;
    let currentLogIndex = 0;

    const interval = setInterval(() => {
        if (currentLogIndex >= logs.length) {
            clearInterval(interval);
            showBattleResult(battleData);
            return;
        }

        const log = logs[currentLogIndex];
        const isPlayer = log.attacker === 'player';
        
        // Log entry UI
        const entryDiv = document.createElement('div');
        entryDiv.className = `battle-log-entry bg-slate-700/50 rounded-2xl p-3 border ${isPlayer ? 'border-emerald-500/30' : 'border-rose-500/30'} flex flex-col gap-1`;
        
        const turnText = `<span class="text-[9px] font-black text-slate-400">回合 ${log.turn}</span>`;
        
        let actionText = '';
        if (isPlayer) {
            actionText = `<div class="text-xs text-white"><span class="font-black text-emerald-400">${battleData.player.name}</span> 攻擊了 <span class="font-black text-rose-400">${battleData.enemy.name}</span></div>`;
        } else {
            actionText = `<div class="text-xs text-white"><span class="font-black text-rose-400">${battleData.enemy.name}</span> 攻擊了 <span class="font-black text-emerald-400">${battleData.player.name}</span></div>`;
        }

        let dmgText = `<div class="text-sm font-black ${log.is_crit ? 'text-amber-400' : 'text-rose-400'}">${log.is_crit ? '⚡爆擊！' : ''}造成 ${log.damage} 傷害</div>`;

        entryDiv.innerHTML = turnText + actionText + dmgText;
        logArea.appendChild(entryDiv);
        logArea.scrollTop = logArea.scrollHeight;

        // Visual Effects
        const targetVisual = isPlayer ? document.getElementById('battle-enemy-visual') : document.getElementById('battle-player-visual');
        const hpBar = isPlayer ? document.getElementById('battle-enemy-hp-bar') : document.getElementById('battle-player-hp-bar');
        const hpText = isPlayer ? document.getElementById('battle-enemy-hp-text') : document.getElementById('battle-player-hp-text');

        // Shake target
        targetVisual.classList.remove('battle-shake');
        void targetVisual.offsetWidth; // trigger reflow
        targetVisual.classList.add('battle-shake');

        // Flash damage number
        const dmgLabel = document.createElement('div');
        dmgLabel.className = `damage-number text-2xl ${log.is_crit ? 'text-amber-400' : 'text-rose-500'}`;
        dmgLabel.textContent = '-' + log.damage;
        targetVisual.appendChild(dmgLabel);
        setTimeout(() => dmgLabel.remove(), 800);

        // Update HP
        const hpPercent = Math.max(0, (log.target_hp / log.target_max_hp) * 100);
        hpBar.style.width = `${hpPercent}%`;
        hpText.textContent = `${Math.max(0, log.target_hp)} / ${log.target_max_hp}`;

        currentLogIndex++;
    }, 400); // 400ms delay per turn
}

// 顯示戰鬥結果
function showBattleResult(battleData) {
    const resultArea = document.getElementById('battle-result-area');
    const resultText = document.getElementById('battle-result-text');
    const rewardsArea = document.getElementById('battle-rewards-area');
    
    resultArea.classList.remove('hidden');

    if (battleData.result === 'win') {
        resultText.innerHTML = '🎉 戰鬥勝利！';
        resultText.className = 'text-3xl font-black mb-4 text-emerald-500 victory-anim';
        
        if (battleData.is_first_clear && battleData.rewards) {
            rewardsArea.innerHTML = `
                <div class="w-full flex flex-col items-center gap-2">
                    <div class="text-xs font-black text-indigo-600">🏆 首次通關獎勵發放！</div>
                    <div class="flex gap-3 justify-center">
                        <div class="bg-indigo-50 p-3 rounded-2xl border border-indigo-100 flex flex-col items-center min-w-[80px]">
                            <span class="text-sm">💎</span>
                            <span class="text-lg font-black text-indigo-600">+${battleData.rewards.diamonds || 0}</span>
                        </div>
                        <div class="bg-amber-50 p-3 rounded-2xl border border-amber-100 flex flex-col items-center min-w-[80px]">
                            <span class="text-sm">⚡</span>
                            <span class="text-lg font-black text-amber-600">+${battleData.rewards.energy || 0}</span>
                        </div>
                    </div>
                </div>
            `;
        } else {
            rewardsArea.innerHTML = `
                <div class="text-xs font-black text-slate-500 bg-slate-100 px-4 py-2.5 rounded-2xl border border-slate-200/60 text-center">
                    ✨ 再次通關成功！（已領取過一次性首通獎勵）
                </div>
            `;
        }
    } else {
        resultText.innerHTML = '💀 戰鬥失敗...';
        resultText.className = 'text-3xl font-black mb-4 text-slate-500';
        rewardsArea.innerHTML = `<div class="text-sm font-bold text-slate-400">請多訓練怪獸數值再來挑戰！</div>`;
    }
}

// 關閉戰鬥視窗
function closeBattleModal() {
    document.getElementById('modal-battle').classList.add('hidden');
    loadMonsterStats();
    loadBattleStages();
    loadDashboardData();
    updateMonsterUI();
}
