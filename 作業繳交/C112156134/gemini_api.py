import os
import json
from google import genai
from google.genai import types
from pydantic import BaseModel, Field
from dotenv import load_dotenv

load_dotenv()

# 1. 定義豐富的多維度營養結構（特別針對糖尿病與健康管理）
class NutritionResult(BaseModel):
    food_name: str = Field(description="辨識出的食物名稱，例如：低脂雞胸肉沙拉")
    calories: float = Field(description="預估總熱量 (大卡 kcal)")
    carbs: float = Field(description="碳水化合物含量 (公克 g) - 糖尿病控糖靈魂指標")
    protein: float = Field(description="蛋白質含量 (公克 g)")
    fat: float = Field(description="脂肪含量 (公克 g)")
    fiber: float = Field(description="膳食纖維含量 (公克 g) - 延緩血糖上升重點指標")
    sugar: float = Field(description="精緻糖分含量 (公克 g) - 控糖需避免過量")
    sodium: float = Field(description="鈉含量 (毫克 mg) - 心血管與血壓健康指標")
    gi_level: str = Field(description="預估升糖指數估計等級，填入：'低'、'中' 或 '高'")
    nutrition_advice: str = Field(description="給使用者的詳細專業營養師與糖尿病控糖飲食建議")

# 2. 核心分析函式
def analyze_food_nutrition(image_path: str) -> dict:
    """
    辨識食物照片並回傳豐富結構化的多維營養資訊
    """
    try:
        client = genai.Client()

        if not os.path.exists(image_path):
            return {"status": "error", "message": f"找不到圖片檔案: {image_path}"}

        with open(image_path, "rb") as f:
            image_bytes = f.read()

        # 呼叫 Gemini 2.5 Flash 進行圖片辨識
        response = client.models.generate_content(
            model='gemini-2.5-flash',
            contents=[
                types.Part.from_bytes(data=image_bytes, mime_type='image/jpeg'),
                "請扮演專業營養師與糖尿病健康顧問，辨識圖片中的食物並精準分析熱量、碳水化合物、蛋白質、脂肪、膳食纖維、糖分、鈉含量及 GI 升糖指數，並給出實用的控糖建議。"
            ],
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema=NutritionResult,
                temperature=0.2,
            ),
        )

        return {"status": "success", "data": json.loads(response.text)}

    except Exception as e:
        return {"status": "error", "message": str(e)}

if __name__ == '__main__':
    test_img = "test.jpg"
    if os.path.exists(test_img):
        print(f"🚀 開始測試 {test_img} 圖片辨識...")
        res = analyze_food_nutrition(test_img)
        print(json.dumps(res, indent=2, ensure_ascii=False))
    else:
        print("請在目錄下放 test.jpg 進行獨立測試")