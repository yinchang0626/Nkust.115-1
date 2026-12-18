const nutritionFields = [
    ['calories', '熱量', 'kcal'], ['carbs', '碳水化合物', 'g'],
    ['protein', '蛋白質', 'g'], ['fat', '脂肪', 'g'],
    ['fiber', '膳食纖維', 'g'], ['sugar', '總糖', 'g'],
    ['sodium', '鈉', 'mg'], ['saturated_fat', '飽和脂肪', 'g'],
    ['cholesterol', '膽固醇', 'mg'], ['potassium', '鉀', 'mg'],
    ['calcium', '鈣', 'mg'], ['iron', '鐵', 'mg']
];

function detailElement(tag, text, parent) {
    const element = document.createElement(tag);
    if (text !== undefined) element.textContent = text;
    if (parent) parent.append(element);
    return element;
}

function nutritionTable(item, parent) {
    const list = detailElement('dl', undefined, parent);
    list.className = 'nutrition-grid';
    nutritionFields.forEach(([key, label, unit]) => {
        const cell = detailElement('div', undefined, list);
        detailElement('dt', label, cell);
        detailElement('dd', item[key] == null ? '未估算' : `${item[key]} ${unit}`, cell);
    });
}

function detailIcon(icon, title, parent, action) {
    const button = detailElement('button', undefined, parent);
    button.type = 'button';
    button.title = title;
    button.setAttribute('aria-label', title);
    button.className = 'detail-icon';
    const symbol = detailElement('i', undefined, button);
    symbol.setAttribute('data-lucide', icon);
    button.onclick = action;
    return button;
}

function updateFoodActions() {
    const save = document.querySelector('#modal-food-result button[onclick="confirmSaveFoodLog()"]');
    save.disabled = !!(state.foodDirty || state.foodBusy);
    save.style.opacity = save.disabled ? '.45' : '1';
    const recheck = document.getElementById('food-recheck');
    if (recheck) {
        recheck.disabled = !!state.foodBusy;
        recheck.textContent = state.foodBusy ? '處理中…' : '重新分析營養';
    }
    const status = document.getElementById('food-edit-status');
    if (status) status.textContent = state.foodDirty ? '清單已修改，營養數值待重新分析' : '照片估算值';
}

function renderFoodEditor(data, reset = true) {
    if (reset) {
        state.foodDraft = structuredClone(data.foods || [{name: data.food_name, portion: '1份', ingredients: []}]);
        state.foodDirty = false;
    }
    let root = document.getElementById('food-editor');
    if (!root) {
        root = document.createElement('section');
        root.id = 'food-editor';
        document.getElementById('res-advice-detail').parentElement.before(root);
    }
    root.replaceChildren();
    const total = detailElement('details', undefined, root);
    detailElement('summary', '整餐營養明細', total);
    nutritionTable(data, total);
    detailElement('h3', '食物與配料', root);
    const status = detailElement('p', '', root);
    status.id = 'food-edit-status';
    const dirty = () => { state.foodDirty = true; updateFoodActions(); };
    const refresh = () => { dirty(); renderFoodEditor(data, false); };
    const row = (item, array, index, parent, ingredient = false) => {
        const line = detailElement('div', undefined, parent);
        line.className = 'food-edit-row';
        for (const [key, label] of [['name', ingredient ? '配料名稱' : '食物名稱'], ['portion', '份量／重量']]) {
            const field = detailElement('label', label, line);
            const input = detailElement('input', undefined, field);
            input.value = item[key] || '';
            input.maxLength = 100;
            input.oninput = () => { item[key] = input.value; dirty(); };
        }
        detailIcon('trash-2', ingredient ? '刪除配料' : '刪除食物', line, () => { array.splice(index, 1); refresh(); });
        const detail = detailElement('details', undefined, parent);
        detailElement('summary', ingredient ? '配料營養' : '營養與配料', detail);
        nutritionTable(item, detail);
        if (!ingredient) {
            item.ingredients ||= [];
            item.ingredients.forEach((part, i) => row(part, item.ingredients, i, detail, true));
            detailIcon('plus', '新增配料', detail, () => {
                item.ingredients.push({name: '', portion: '', ingredients: []});
                refresh();
                root.querySelectorAll(':scope > .food-entry')[index].querySelector('details').open = true;
            });
        }
    };
    state.foodDraft.forEach((food, i) => {
        const entry = detailElement('div', undefined, root);
        entry.className = 'food-entry';
        row(food, state.foodDraft, i, entry);
    });
    detailIcon('plus', '新增食物', root, () => { state.foodDraft.push({name: '', portion: '1份', ingredients: []}); refresh(); });
    const recheck = detailElement('button', '重新分析營養', root);
    recheck.id = 'food-recheck';
    recheck.className = 'food-recheck';
    recheck.onclick = reanalyzeFood;
    updateFoodActions();
    lucide.createIcons();
}

async function reanalyzeFood() {
    if (state.foodBusy) return;
    const foods = state.foodDraft.map(food => ({name: food.name.trim(), portion: food.portion.trim(),
        ingredients: food.ingredients.map(part => ({name: part.name.trim(), portion: part.portion.trim()}))}));
    if (!foods.length || foods.some(food => [food, ...food.ingredients].some(item => !item.name || !item.portion))) {
        showNotification('請至少保留一項食物，並填寫所有名稱與份量', 'error');
        return;
    }
    state.foodBusy = true;
    updateFoodActions();
    document.getElementById('ai-loading-overlay').classList.remove('hidden');
    try {
        const form = new FormData();
        form.append('image', state.selectedFoodFile);
        form.append('foods', JSON.stringify(foods));
        const response = await fetchWithAuth('/api/food/analyze', {method: 'POST', body: form});
        const result = await response.json();
        if (!response.ok || result.status !== 'success') throw new Error(result.message || '分析失敗');
        displayAiFoodResult(result.data);
    } catch (error) {
        showNotification(error.message || '連線失敗，請重試', 'error');
    } finally {
        state.foodBusy = false;
        updateFoodActions();
        document.getElementById('ai-loading-overlay').classList.add('hidden');
    }
}

let doctorDailyData = {food: [], water: [], walk: []};

function renderDoctorDailyDetails(day) {
    const data = Object.fromEntries(['food', 'water', 'walk'].map(key => [key, (doctorDailyData[key] || []).filter(row => row.log_date === day)]));
    const total = (rows, key) => Math.round(rows.reduce((sum, row) => sum + (Number(row[key]) || 0), 0) * 100) / 100;
    const time = row => String(row.created_at || '').split(/[T ]/)[1]?.slice(0, 5) || '';
    for (const [kind, id, unit, valueKey] of [['water', 'modal-patient-water', 'ml', 'amount'], ['walk', 'modal-patient-walk', '步', 'steps']]) {
        const summary = document.getElementById(id);
        summary.textContent = data[kind].length ? `${total(data[kind], valueKey)} ${unit}` : '當天尚無紀錄';
        let details = document.getElementById(id + '-details');
        if (!details) {
            details = detailElement('details', undefined, summary.parentElement);
            details.id = id + '-details';
        }
        details.replaceChildren();
        detailElement('summary', `${day} · ${data[kind].length} 筆`, details);
        const list = detailElement('div', undefined, details);
        list.className = 'glucose-scroll';
        data[kind].forEach(row => {
            const entry = detailElement('div', undefined, list);
            entry.className = 'glucose-record';
            detailElement('strong', `${time(row)} · ${row[valueKey]} ${unit}`, entry);
            if (kind === 'walk') detailElement('div', `${row.distance_km || 0} km · ${row.duration_min || 0} 分鐘 · ${row.calories_burned || 0} kcal`, entry);
            if (row.note) detailElement('p', row.note, entry);
        });
        if (!data[kind].length) detailElement('p', '當天尚無紀錄', list);
    }
    const foodList = document.getElementById('modal-patient-food-list');
    foodList.replaceChildren();
    const heading = foodList.previousElementSibling;
    heading.textContent = `${day} 飲食 · ${data.food.length} 筆`;
    if (!data.food.length) { detailElement('p', '當天尚無飲食紀錄', foodList); return; }
    detailElement('p', `合計 ${total(data.food, 'calories')} kcal · 碳水 ${total(data.food, 'carbs')} g · 蛋白質 ${total(data.food, 'protein')} g`, foodList);
    data.food.forEach(food => {
        const details = detailElement('details', undefined, foodList);
        details.className = 'glucose-record';
        detailElement('summary', `${time(food)} ${food.meal_type || ''} · ${food.food_name} · ${food.calories ?? '未估算'} kcal`, details);
        nutritionTable(food, details);
        detailElement('p', `GI：${food.gi_level || '未估算'}`, details);
        if (food.nutrition_advice) detailElement('p', food.nutrition_advice, details);
        try {
            const saved = JSON.parse(food.nutrition_details || '{}');
            (saved.foods || []).forEach(item => {
                const itemDetail = detailElement('details', undefined, details);
                detailElement('summary', `${item.name} · ${item.portion || ''}`, itemDetail);
                nutritionTable(item, itemDetail);
                (item.ingredients || []).forEach(part => {
                    const ingredient = detailElement('details', undefined, itemDetail);
                    detailElement('summary', `${part.name} · ${part.portion || ''}`, ingredient);
                    nutritionTable(part, ingredient);
                });
            });
        } catch (_) { /* Older records may not contain structured nutrition. */ }
    });
}

function renderDoctorGlucoseRows(logs, range = {}) {
    const allLogs = logs;
    let root = document.getElementById('doctor-glucose-records');
    if (!root) {
        root = document.createElement('section');
        root.id = 'doctor-glucose-records';
        document.getElementById('chart-doctor-patient-glucose').parentElement.after(root);
    }
    root.replaceChildren();
    const today = new Date();
    const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const dates = [...logs, ...doctorDailyData.food, ...doctorDailyData.water, ...doctorDailyData.walk].map(log => log.log_date);
    const selected = range.day || dates.sort().at(-1) || todayKey;
    const month = range.month || selected.slice(0, 7);
    const [year, monthNumber] = month.split('-').map(Number);
    const filters = detailElement('div', undefined, root);
    filters.className = 'glucose-calendar-toolbar';
    const moveMonth = delta => {
        const date = new Date(year, monthNumber - 1 + delta, 1);
        const next = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
        renderDoctorGlucoseRows(allLogs, {month: next, day: next + '-01'});
    };
    detailIcon('chevron-left', '上個月', filters, () => moveMonth(-1));
    const monthInput = detailElement('input', undefined, filters);
    monthInput.type = 'month';
    monthInput.value = month;
    monthInput.setAttribute('aria-label', '血糖紀錄月份');
    monthInput.onchange = () => {
        if (/^\d{4}-\d{2}$/.test(monthInput.value)) renderDoctorGlucoseRows(allLogs, {month: monthInput.value, day: monthInput.value + '-01'});
    };
    detailIcon('chevron-right', '下個月', filters, () => moveMonth(1));
    const calendar = detailElement('div', undefined, root);
    calendar.className = 'glucose-calendar';
    ['日', '一', '二', '三', '四', '五', '六'].forEach(day => detailElement('span', day, calendar));
    const counts = new Map();
    logs.forEach(log => counts.set(log.log_date, (counts.get(log.log_date) || 0) + 1));
    const offset = new Date(year, monthNumber - 1, 1).getDay();
    const length = new Date(year, monthNumber, 0).getDate();
    for (let cell = 0; cell < 42; cell++) {
        const day = cell - offset + 1;
        if (day < 1 || day > length) { detailElement('span', '', calendar); continue; }
        const key = `${month}-${String(day).padStart(2, '0')}`;
        const count = counts.get(key) || 0;
        const button = detailElement('button', undefined, calendar);
        button.type = 'button';
        button.className = 'glucose-day';
        button.setAttribute('aria-label', `${key}，${count}筆血糖紀錄`);
        button.setAttribute('aria-pressed', String(key === selected));
        if (key === todayKey) button.setAttribute('aria-current', 'date');
        detailElement('span', String(day), button);
        detailElement('small', count ? `${count}筆` : '', button);
        button.onclick = () => {
            renderDoctorGlucoseRows(allLogs, {month, day: key});
            root.querySelector('[aria-pressed="true"]').focus({preventScroll: true});
        };
    }
    logs = logs.filter(log => log.log_date === selected);
    detailElement('h4', `${selected} · 共 ${logs.length} 筆`, root);
    const records = detailElement('div', undefined, root);
    records.className = 'glucose-scroll';
    records.setAttribute('aria-live', 'polite');
    if (!logs.length) detailElement('p', '當天沒有血糖紀錄', records);
    let remaining;
    logs.forEach((log, index) => {
        if (index === 3) {
            remaining = detailElement('details', undefined, records);
            detailElement('summary', `查看更多 · 其餘 ${logs.length - 3} 筆`, remaining);
        }
        const row = detailElement('div', undefined, index >= 3 ? remaining : records);
        row.className = 'glucose-record';
        detailElement('strong', `${log.value} mg/dL · ${log.timing}`, row);
        detailElement('div', `${log.log_date} · ${String(log.created_at || '').split(/[T ]/)[1] || ''}`, row);
        detailElement('p', log.note || '無備註', row);
    });
    lucide.createIcons();
    renderDoctorDailyDetails(selected);
}

const detailStyles = document.createElement('style');
detailStyles.textContent = `
#food-editor{width:100%;text-align:left;margin-bottom:20px;min-width:0}
#food-editor h3,#doctor-glucose-records h4{font-size:14px;font-weight:700;margin:12px 0 8px}
#food-edit-status{font-size:12px;color:#647048;margin:8px 0}
.nutrition-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;padding:10px 0;font-size:12px}
.nutrition-grid dt{color:#667065}.nutrition-grid dd{font-weight:600}
.food-entry{border-top:1px solid #ddd;padding:10px 0}
.food-edit-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,.8fr) 32px;gap:6px;align-items:end}
.food-edit-row label{font-size:11px;min-width:0}.food-edit-row input{width:100%;border:1px solid #bac5bc;border-radius:6px;padding:7px;font-size:13px;color:#222;background:white}
.detail-icon{width:32px;height:32px;display:inline-flex;align-items:center;justify-content:center;color:#286449}
.detail-icon svg{width:18px;height:18px}
#food-editor summary,#doctor-glucose-records summary{cursor:pointer;font-size:12px;color:#256548;padding:8px 0}
.food-recheck{font-size:13px;padding:8px 12px;background:#e0efe5;color:#18583d;border-radius:6px;margin:8px}
#doctor-glucose-records{margin-top:12px;min-width:0}.glucose-record{border-bottom:1px solid #ddd;padding:8px 0;font-size:12px;overflow-wrap:anywhere}.glucose-record div{color:#666;font-size:11px}.glucose-record p{white-space:pre-wrap}
#patient-detail-scroll{overscroll-behavior-y:contain;scrollbar-gutter:stable}
#modal-patient-detail > div{overflow:hidden;min-height:0}
#modal-patient-detail > div > div:first-child{flex-shrink:0}
.glucose-scroll{overflow:visible}
.glucose-calendar-toolbar{display:grid;grid-template-columns:36px minmax(0,1fr) 36px;align-items:center;gap:8px;margin:12px 0}
.glucose-calendar-toolbar input{width:100%;min-width:0;text-align:center;font-size:14px;font-weight:700;background:white;border:1px solid #cbd5cf;border-radius:6px;padding:6px}
.glucose-calendar{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));grid-template-rows:24px repeat(6,44px);gap:3px;text-align:center;font-size:12px}
.glucose-day{display:flex;flex-direction:column;align-items:center;justify-content:center;min-width:0;border-radius:6px;color:#263c32;background:white;border:1px solid #e0e7e3}
.glucose-day small{height:13px;font-size:9px;color:#278255;line-height:13px}
.glucose-day:hover{background:#edf5ef}.glucose-day[aria-current]{border-color:#b76b20}
.glucose-day[aria-pressed="true"]{background:#246745;color:white;border-color:#246745}.glucose-day[aria-pressed="true"] small{color:white}
.glucose-day:focus-visible{outline:2px solid #b76b20;outline-offset:1px}
`;
document.head.append(detailStyles);
