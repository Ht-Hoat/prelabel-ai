# AI Service - FastAPI
# M0: image nhẹ, chưa cài torch/ultralytics nặng. Khi Trí cắm model (M1/M2),
# bổ sung các dependency AI vào requirements.txt và cân nhắc base image có sẵn CUDA nếu chạy GPU.
FROM python:3.11-slim

WORKDIR /app

# libgl1 + libglib2.0-0: OpenCV cần khi xử lý ảnh/mask (dùng từ M2).
RUN apt-get update && apt-get install -y --no-install-recommends \
    libgl1 libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
