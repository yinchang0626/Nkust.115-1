<?php
// ==========================================
// 獨立測試腳本：不需要 Laravel，有 PHP 就能直接跑！
// ==========================================

// 1. 設定你的真實 API 金鑰
$apiKey = "你的_GEMINI_API_金鑰"; 

// 2. 設定你的測試圖片路徑 (請在隔壁放一張 test.jpg)
$imagePath = __DIR__ . '/test.jpg'; 

if (!file_exists($imagePath)) {
    die("❌ 錯誤：請在同一個資料夾放一張名為 'test.jpg' 的食物圖片！\n");
}

if ($apiKey === "你的_GEMINI_API_金鑰" || empty($apiKey)) {
    die("❌ 錯誤：請先將程式碼第 7 行的 $apiKey 修改為你真實的 Gemini API Key！\n");
}

echo "🚀 [純 PHP 測試] 正在發送圖片至 Gemini API，請稍候...\n\n";

// 3. 讀取圖片並轉為 Base64
$imageData = base64_encode(file_get_contents($imagePath));
$mimeType = mime_content_type($imagePath) ?: 'image/jpeg';

// 4. 定義 JSON Schema 結構 (強制定型)
$schema = [
    'type' => 'OBJECT',
    'properties' => [
        'food_name' => ['type' => 'STRING', 'description' => '辨識出的食物名稱'],
        'calories' => ['type' => 'INTEGER', 'description' => '預估總熱量 (kcal)'],
        'protein' => ['type' => 'NUMBER', 'description' => '蛋白質 (g)'],
        'fat' => ['type' => 'NUMBER', 'description' => '脂肪 (g)'],
        'carbs' => ['type' => 'NUMBER', 'description' => '碳水化合物 (g)'],
        'nutrition_advices' => [
            'type' => 'ARRAY',
            'items' => ['type' => 'STRING'],
            'description' => '飲食建議，請精簡條列拆分成 3 到 4 個短句放入陣列。'
        ]
    ],
    'required' => ['food_name', 'calories', 'protein', 'fat', 'carbs', 'nutrition_advices']
];

// 5. 構建 Payload
$payload = [
    'contents' => [
        [
            'parts' => [
                ['inlineData' => ['mimeType' => $mimeType, 'data' => $imageData]],
                ['text' => "請扮演專業營養師，辨識這張圖片中的食物並分析營養成分，給出條列式建議。"]
            ]
        ]
    ],
    'generationConfig' => [
        'responseMimeType' => 'application/json',
        'responseSchema' => $schema,
        'temperature' => 0.2
    ]
];

// 6. 使用純 PHP 的 cURL 發送 HTTP POST 請求
$url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={$apiKey}";

$ch = curl_init($url);
curl_setopt($ch, CURLOPT_HTTPHEADER, ['Content-Type: application/json']);
curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($payload));
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false); // 避免本機開發環境憑證問題

$response = curl_exec($ch);
$httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

// 7. 解析並顯示結果
if ($httpCode === 200) {
    $responseData = json_decode($response, true);
    $textResult = $responseData['candidates'][0]['content']['parts'][0]['text'] ?? '{}';
    $data = json_decode($textResult, true);

    echo "✅ 辨識成功！\n";
    echo "========================================\n";
    echo "食物名稱: " . ($data['food_name'] ?? '無法辨識') . "\n";
    echo "總熱量: " . ($data['calories'] ?? 0) . " kcal\n";
    echo "蛋白質: " . ($data['protein'] ?? 0) . " g\n";
    echo "脂肪: " . ($data['fat'] ?? 0) . " g\n";
    echo "碳水: " . ($data['carbs'] ?? 0) . " g\n";
    echo "---------------- 飲食建議 ----------------\n";
    if (isset($data['nutrition_advices'])) {
        foreach ($data['nutrition_advices'] as $index => $advice) {
            echo ($index + 1) . ". " . $advice . "\n";
        }
    }
    echo "========================================\n";
} else {
    echo "❌ 辨識失敗！HTTP 狀態碼: {$httpCode}\n";
    echo "回應內容: " . $response . "\n";
}