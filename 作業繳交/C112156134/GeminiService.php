<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class GeminiService
{
    /**
     * 辨識食物圖片並回傳詳細營養資訊（包含熱量與主要健康指標）
     * 
     * @param string $imagePath 本地圖片的絕對路徑
     * @return array
     */
    public function analyzeFoodNutrition(string $imagePath): array
    {
        if (!file_exists($imagePath)) {
            return ['status' => 'error', 'message' => '檔案不存在'];
        }

        $apiKey = env('GEMINI_API_KEY');
        if (!$apiKey) {
            return ['status' => 'error', 'message' => '找不到 GEMINI_API_KEY，請確認 .env 設定'];
        }

        // 讀取圖片並轉為 Base64
        $imageData = base64_encode(file_get_contents($imagePath));
        $mimeType = mime_content_type($imagePath) ?: 'image/jpeg';

        // 端點 URL (Gemini 2.5 Flash)
        $url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={$apiKey}";

        // 多維度 JSON Schema
        $schema = [
            'type' => 'OBJECT',
            'properties' => [
                'food_name' => ['type' => 'STRING', 'description' => '辨識出的食物名稱'],
                'calories' => ['type' => 'NUMBER', 'description' => '預估總熱量 (kcal)'],
                'carbs' => ['type' => 'NUMBER', 'description' => '碳水化合物 (g) - 控糖重點'],
                'protein' => ['type' => 'NUMBER', 'description' => '蛋白質 (g)'],
                'fat' => ['type' => 'NUMBER', 'description' => '脂肪 (g)'],
                'fiber' => ['type' => 'NUMBER', 'description' => '膳食纖維 (g) - 延緩血糖升速'],
                'sugar' => ['type' => 'NUMBER', 'description' => '糖分 (g)'],
                'sodium' => ['type' => 'NUMBER', 'description' => '鈉含量 (mg)'],
                'gi_level' => ['type' => 'STRING', 'description' => '升糖指數估計：低 / 中 / 高'],
                'nutrition_advice' => ['type' => 'STRING', 'description' => '專業營養師控糖飲食建議']
            ],
            'required' => ['food_name', 'calories', 'carbs', 'protein', 'fat', 'fiber', 'sugar', 'sodium', 'gi_level', 'nutrition_advice']
        ];

        $payload = [
            'contents' => [
                [
                    'parts' => [
                        ['inlineData' => ['mimeType' => $mimeType, 'data' => $imageData]],
                        ['text' => "請扮演專業營養師與糖尿病健康顧問，辨識這張圖片中的食物並分析營養成分，給出控糖建議。"]
                    ]
                ]
            ],
            'generationConfig' => [
                'responseMimeType' => 'application/json',
                'responseSchema' => $schema,
                'temperature' => 0.2
            ]
        ];

        try {
            $response = Http::withHeaders(['Content-Type' => 'application/json'])->post($url, $payload);

            if ($response->failed()) {
                return ['status' => 'error', 'message' => 'Gemini API 回傳錯誤: ' . $response.body()];
            }

            $responseData = $response->json();
            $textResult = $responseData['candidates'][0]['content']['parts'][0]['text'] ?? '{}';
            
            return [
                'status' => 'success',
                'data' => json_decode($textResult, true)
            ];

        } catch (\Exception $e) {
            Log::error('Gemini 呼叫異常: ' . $e->getMessage());
            return ['status' => 'error', 'message' => '系統異常: ' . $e->getMessage()];
        }
    }
}