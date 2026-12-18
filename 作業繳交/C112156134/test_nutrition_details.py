import io
import json
import os
import tempfile
import unittest
from unittest.mock import patch

import app as backend
import database


class NutritionFlowTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.original_db = database.DB_PATH
        database.DB_PATH = os.path.join(self.directory.name, 'test.db')
        database.init_db()
        self.original_upload = backend.app.config['UPLOAD_FOLDER']
        backend.app.config['UPLOAD_FOLDER'] = self.directory.name
        self.client = backend.app.test_client()
        self.auth = {'Authorization': 'Bearer ' + backend.auth_serializer.dumps(1)}

    def tearDown(self):
        database.DB_PATH = self.original_db
        backend.app.config['UPLOAD_FOLDER'] = self.original_upload
        self.directory.cleanup()

    def test_corrections_sent_and_saved(self):
        foods = [{'name': '漢堡', 'portion': '1個', 'ingredients': [{'name': '牛肉', 'portion': '80g'}]}]
        data = {'food_name': '漢堡', 'foods': foods, 'calories': 400, 'protein': 20}
        with patch.object(backend, 'call_gemini_vision', return_value={'status': 'success', 'data': data}) as ai:
            response = self.client.post('/api/food/analyze', headers=self.auth, data={
                'image': (io.BytesIO(b'test'), 'food.jpg'), 'foods': json.dumps(foods)})
            self.assertEqual(response.status_code, 200)
            self.assertEqual(ai.call_args.args[1], foods)
        saved = self.client.post('/api/food', headers=self.auth, json=response.json['data'])
        self.assertEqual(saved.status_code, 200)
        conn = database.get_db_connection()
        row = conn.execute('SELECT nutrition_details FROM food_logs').fetchone()
        self.assertEqual(json.loads(row[0])['foods'], foods)
        conn.close()

    def test_empty_correction_rejected(self):
        response = self.client.post('/api/food/analyze', headers=self.auth, data={'foods': '[]'})
        self.assertEqual(response.status_code, 400)

    def test_unbound_doctor_denied(self):
        self.assertEqual(self.client.get('/api/doctor/patient/2/detail', headers=self.auth).status_code, 403)

    def test_forged_identity_rejected(self):
        self.assertEqual(self.client.get('/api/dashboard/today', headers={'Authorization': 'Bearer token_user_1'}).status_code, 401)
        self.assertEqual(self.client.get('/api/dashboard/today?user_id=1').status_code, 401)


if __name__ == '__main__':
    unittest.main()
