"""
finetune.py — Huấn luyện lại (fine-tune) YOLOv8 trên dữ liệu lĩnh vực của nhóm.
(Phần của Trí — Giai đoạn 1: làm model giỏi hơn trên miền đã chọn, ví dụ giao thông.)

Cần: một dataset YOLO-format có file data.yaml (ví dụ tải từ Roboflow ở định dạng YOLOv8).
Chạy trong container AI:
    docker exec -it prelabel_ai python scripts/finetune.py \
        --data datasets/xe/data.yaml --model yolov8n.pt --epochs 50

Kết quả:
- Trọng số tốt nhất: runs/detect/<name>/weights/best.pt
- In mAP sau fine-tune để so với baseline (chạy eval_map.py trước để có baseline).
"""
import argparse
from ultralytics import YOLO


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", required=True, help="đường dẫn data.yaml của dataset lĩnh vực")
    ap.add_argument("--model", default="yolov8n.pt", help="model khởi đầu (transfer learning)")
    ap.add_argument("--epochs", type=int, default=50)
    ap.add_argument("--imgsz", type=int, default=640)
    ap.add_argument("--name", default="finetune")
    ap.add_argument("--device", default="cpu")
    args = ap.parse_args()

    model = YOLO(args.model)

    # Đo mAP TRƯỚC fine-tune (baseline) trên tập val của chính dataset này.
    print(">> Baseline (trước fine-tune):")
    base = model.val(data=args.data, device=args.device, verbose=False)
    print(f"   mAP50={base.box.map50:.3f}  mAP50-95={base.box.map:.3f}")

    # Fine-tune.
    print(">> Bắt đầu fine-tune ...")
    model.train(
        data=args.data, epochs=args.epochs, imgsz=args.imgsz,
        name=args.name, device=args.device,
    )

    # Đo lại SAU fine-tune để thấy mức cải thiện.
    print(">> Sau fine-tune:")
    after = model.val(data=args.data, device=args.device, verbose=False)
    print(f"   mAP50={after.box.map50:.3f}  mAP50-95={after.box.map:.3f}")

    print(">> Trọng số tốt nhất lưu ở: runs/detect/%s/weights/best.pt" % args.name)


if __name__ == "__main__":
    main()
