# ai/scripts — công cụ cho phần AI (Trí)

Chạy trong container AI (đã có sẵn ultralytics + torch), ví dụ:
```
docker exec -it prelabel_ai python scripts/<tên_script>.py ...
```

| Script | Dùng để | Giai đoạn | Ví dụ |
|---|---|---|---|
| `eval_map.py` | So sánh mAP giữa YOLOv8n/m/l → chọn model | 0 | `python scripts/eval_map.py --data coco128.yaml --models yolov8n.pt yolov8m.pt yolov8l.pt` |
| `finetune.py` | Huấn luyện lại YOLO trên dữ liệu lĩnh vực (đo mAP trước/sau) | 1 | `python scripts/finetune.py --data datasets/xe/data.yaml --model yolov8n.pt --epochs 50` |
| `active_learning.py` | Chấm điểm bất định + xếp ảnh nên gán trước (Active Learning) | 1 | `python scripts/active_learning.py --images datasets/pool --method entropy --top 20` |

Ghi chú:
- `eval_map.py` với `coco128.yaml` sẽ tự tải dataset coco128 (không cần chuẩn bị gì).
- `finetune.py` cần một dataset YOLO-format có `data.yaml` (ví dụ tải từ Roboflow ở định dạng YOLOv8).
- `active_learning.py` xuất `uncertain_ranking.csv` — ảnh bất định nhất ở trên, đưa người gán trước.
