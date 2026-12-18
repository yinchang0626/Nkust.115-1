const {chromium} = require('C:/Users/USER/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
(async () => {
    const browser = await chromium.launch({headless: true, channel: 'msedge'});
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    for (const width of [390, 1280]) {
        await page.setViewportSize({width, height: 900});
        await page.goto('http://127.0.0.1:5012');
        await page.evaluate(() => {
            document.getElementById('modal-auth').classList.add('hidden');
            currentUser = {id: 1};
            displayAiFoodResult({image_url: '/static/uploads/20260731_141834_test.jpg', food_name: '漢堡與牛奶', calories: 550, carbs: 45, protein: 30,
                foods: [{name: '漢堡', portion: '1個', calories: 400, ingredients: [{name: '牛肉', portion: '80g', calories: 180}]}]});
        });
        await page.getByRole('button', {name: '新增食物', exact: true}).click();
        if (!await page.locator('button[onclick="confirmSaveFoodLog()"]').isDisabled()) throw Error('Dirty save enabled');
        await page.waitForTimeout(600);
        await page.screenshot({path: `ui-food-${width}.png`, fullPage: true});
        await page.evaluate(() => {
            closeModal('modal-food-result');
            openModal('modal-patient-detail');
            doctorDailyData = {water: [{log_date: '2026-09-14', amount: 350}], walk: [{log_date: '2026-09-14', steps: 4500}], food: [{log_date: '2026-09-14', food_name: '測試午餐', calories: 500}]};
            renderDoctorGlucoseRows(Array.from({length: 40}, (_, i) => ({value: 110 + i, timing: '餐後', log_date: '2026-09-14', created_at: '2026-09-14 10:30:00', note: '逐筆完整備註'})));
        });
        if (await page.locator('#doctor-glucose-records .glucose-record').count() !== 40) throw Error('Missing glucose rows');
        await page.getByRole('button', {name: '2026-09-15，0筆血糖紀錄', exact: true}).click();
        if (await page.locator('.glucose-record').count() !== 0) throw Error('Date filter failed');
        if (!(await page.locator('#modal-patient-water').textContent()).includes('尚無紀錄')) throw Error('Stale water');
        if (!(await page.locator('#modal-patient-food-list').textContent()).includes('尚無飲食紀錄')) throw Error('Stale food');
        await page.getByRole('button', {name: '上個月', exact: true}).click();
        if (await page.locator('input[type="month"]').inputValue() !== '2026-08') throw Error('Month navigation failed');
        await page.getByRole('button', {name: '下個月', exact: true}).click();
        await page.getByRole('button', {name: '2026-09-14，40筆血糖紀錄', exact: true}).click();
        if (await page.locator('#doctor-glucose-records .glucose-record').count() !== 40) throw Error('Date reset failed');
        if (await page.locator('#modal-patient-water').textContent() !== '350 ml') throw Error('Water total failed');
        if (await page.locator('#modal-patient-walk').textContent() !== '4500 步') throw Error('Steps total failed');
        await page.locator('.glucose-calendar-toolbar').scrollIntoViewIfNeeded();
        await page.locator('#doctor-glucose-records summary').click();
        const record = page.locator('#doctor-glucose-records .glucose-record').nth(4);
        await record.scrollIntoViewIfNeeded();
        await record.hover();
        const scroll = page.locator('#patient-detail-scroll');
        const before = await scroll.evaluate(el => el.scrollTop);
        await page.mouse.wheel(0, 250);
        await page.waitForTimeout(350);
        if (await scroll.evaluate(el => el.scrollTop) <= before) throw Error('Wheel trapped inside records');
        const nested = await scroll.evaluate(el => [...el.querySelectorAll('*')].filter(child => {
            const style = getComputedStyle(child);
            return ['auto', 'scroll'].includes(style.overflowY) && child.scrollHeight > child.clientHeight;
        }).length);
        if (nested) throw Error('Nested scroll container remains');
        await page.mouse.wheel(0, -180);
        await page.waitForTimeout(350);
        if (await scroll.evaluate(el => el.scrollTop) >= before + 250) throw Error('Upward wheel failed');
        await page.locator('#doctor-glucose-records summary').click();
        await page.locator('.glucose-calendar-toolbar').scrollIntoViewIfNeeded();
        await page.screenshot({path: `ui-glucose-${width}.png`, fullPage: true});
    }
    await browser.close();
    if (errors.length) throw Error(errors.join('\n'));
    console.log('Desktop/mobile editor and glucose expansion passed');
})().catch(error => { console.error(error); process.exit(1); });
