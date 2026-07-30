"""
active_learning.py — Chấm điểm "độ bất định" cho từng ảnh CHƯA gán nhãn, rồi xếp hạng
ảnh nên đưa người gán TRƯỚC (Active Learning). Đây là phần thuật toán đóng góp chính.
(Phần của Trí — Giai đoạn 1.)

Ý tưởng: model càng "lúng túng" trên ảnh nào thì gán nhãn ảnh đó càng dạy được model nhiều.
Ta tính điểm bất định u(x) theo một trong ba cách (khớp công thức trong báo cáo), rồi xếp
ảnh bất định cao lên đầu.

Chạy trong container AI:
    docker exec -it prelabel_ai python scripts/active_learning.py \
        --images datasets/pool --model yolov8n.pt --method entropy --top 20

Xuất ra file CSV (ảnh bất định nhất ở trên) để đưa cho người gán trước.
"""
import argparse
import csv
import glob
import math
import os
from ultralytics import YOLO


def u_least_confidence(confs):
    """u = 1 - độ tự tin cao nhất. Không phát hiện gì -> rất bất định (1.0)."""
    if not confs:
        return 1.0
    return 1.0 - max(confs)


def u_margin(confs):
    """u = 1 - (tự tin cao nhất - tự tin nhì). Hai box sát nhau -> bất định."""
    if len(confs) < 2:
        return 1.0
    s = sorted(confs, reverse=True)
    return 1.0 - (s[0] - s[1])


def u_entropy(confs):
    """Entropy trung bình, coi mỗi box như phân bố [p, 1-p]. Càng gần 0.5 -> càng bất định."""
    if not confs:
        return 1.0
    total = 0.0
    for p in confs:
        p = min(max(p, 1e-6), 1.0 - 1e-6)
        total += -(p * math.log(p) + (1 - p) * math.log(1 - p))
    return total / len(confs)


METHODS = {"least": u_least_confidence, "margin": u_margin, "entropy": u_entropy}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--images", required=True, help="thư mục ảnh chưa gán nhãn")
    ap.add_argument("--model", default="yolov8n.pt")
    ap.add_argument("--method", default="entropy", choices=list(METHODS))
    ap.add_argument("--conf", type=float, default=0.25)
    ap.add_argument("--top", type=int, default=20)
    ap.add_argument("--out", default="uncertain_ranking.csv")
    ap.add_argument("--device", default="cpu")
    args = ap.parse_args()

    score_fn = METHODS[args.method]
    model = YOLO(args.model)

    paths = []
    for ext in ("*.jpg", "*.jpeg", "*.png", "*.bmp"):
        paths += glob.glob(os.path.join(args.images, "**", ext), recursive=True)
    if not paths:
        print("Không tìm thấy ảnh trong:", args.images)
        return

    rows = []
    for p in paths:
        res = model.predict(p, conf=args.conf, device=args.device, verbose=False)[0]
        confs = [float(c) for c in res.boxes.conf] if res.boxes is not None else []
        rows.append((p, score_fn(confs), len(confs)))

    # Bất định cao xếp trước.
    rows.sort(key=lambda x: x[1], reverse=True)

    with open(args.out, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["image", "uncertainty", "num_boxes"])
        for p, s, n in rows:
            w.writerow([p, f"{s:.4f}", n])

    print(f"Đã chấm {len(rows)} ảnh bằng phương pháp '{args.method}', ghi vào {args.out}.")
    print(f"Top {args.top} ảnh BẤT ĐỊNH NHẤT (nên gán trước):")
    for p, s, n in rows[: args.top]:
        print(f"  u={s:.4f}  ({n} box)  {os.path.basename(p)}")


if __name__ == "__main__":
    main()
