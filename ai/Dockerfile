# AI Service - FastAPI
# M0: image nhẹ, chưa cài torch/ultralytics nặng. Khi Trí cắm model (M1/M2),
# bổ sung các dependency AI vào requirements.txt và cân nhắc base image có sẵn CUDA nếu chạy GPU.
FROM python:3.11-slim

WORKDIR /app

# libgl1 + libglib2.0-0: OpenCV cần khi xử lý ảnh/mask (dùng từ M2).
RUN apt-get update && apt-get install -y --no-install-recommends \
    libgl1 libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

# AI_REQ chọn bộ dependency:
#   requirements-lite.txt (mặc định) -> nhẹ, chạy mock, build ~1 phút
#   requirements.txt                 -> đầy đủ torch/ultralytics (model thật)
ARG AI_REQ=requirements-lite.txt
COPY requirements*.txt ./

# Mạng chậm/ổ đĩa hẹp: nếu bản requirements có torch (bản model thật), cài
# torch/torchvision BẢN CPU (không kèm CUDA -> nhỏ hơn ~3-4 lần, không cần GPU),
# lấy từ index CPU của PyTorch, kèm timeout dài + tự thử lại khi mạng chập chờn.
RUN if grep -qiE "^torch" ${AI_REQ}; then \
      pip install --no-cache-dir --timeout=3000 --retries=20 \
        torch==2.11.0 torchvision==0.26.0 \
        --index-url https://download.pytorch.org/whl/cpu ; \
    fi

# Cài phần còn lại; timeout dài + retries để không đứt giữa chừng khi mạng yếu.
RUN pip install --no-cache-dir --timeout=3000 --retries=20 -r ${AI_REQ}

COPY . .

EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
