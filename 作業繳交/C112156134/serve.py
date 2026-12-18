import os

if not os.getenv('SECRET_KEY'):
    from dotenv import load_dotenv
    load_dotenv()
if not os.getenv('SECRET_KEY'):
    raise RuntimeError('Set a persistent SECRET_KEY before starting the deployment server.')

from waitress import serve
from app import app

if __name__ == '__main__':
    serve(app, host='0.0.0.0', port=int(os.getenv('PORT', '5000')), threads=8)
