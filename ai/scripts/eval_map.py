"""
eval_map.py — So sánh mAP giữa nhiều model YOLO trên cùng một dataset.
(Phần của Trí — Giai đoạn 0: chọn model cân bằng tốc độ–chính xác.)

Chạy trong container AI (đã có sẵn ultralytics + torch):
    docker exec -it prelabel_ai python scripts/eval_map.py --data coco128.yaml \
        --models yolov8n.pt yolov8m.pt yolov8l.pt

In ra bảng mAP50 / mAP50-95 cho từng model để điền vào bảng số chung.
"""
import argparse
from ultralytics import YOLO


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", default="coco128.yaml", help="file data.yaml (tự tải nếu là coco128)")
    ap.add_argument("--models", nargs="+", default=["yolov8n.pt", "yolov8m.pt"])
    ap.add_argument("--device", default="cpu")
    args = ap.parse_args()

    print(f"{'model':<14}{'mAP50':>10}{'mAP50-95':>12}{'speed(ms/ảnh)':>16}")
    print("-" * 52)
    for m in args.models:
        r = YOLO(m).val(data=args.data, device=args.device, verbose=False)
        # r.speed là dict {'preprocess','inference','postprocess'} theo ms
        speed = sum(r.speed.values()) if hasattr(r, "speed") else 0.0
        print(f"{m:<14}{r.box.map50:>10.3f}{r.box.map:>12.3f}{speed:>16.1f}")


if __name__ == "__main__":
    main()
