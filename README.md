# Ôn thi Y Di Bi Teo

Web học bằng flashcards, trắc nghiệm, đúng/sai, ghép cặp, điền chỗ trống và thi thử tính giờ, với hiệu ứng anime từ [Sakuga VFX](https://github.com/finktheartist/sakuga-vfx) (MIT).

```
npm install
npm run dev      # chạy khi phát triển
npm test         # test bộ sinh câu hỏi, chấm điểm, ôn tập, nhập/xuất
npm run build    # ra thư mục dist/, đưa lên host tĩnh nào cũng được
```

Dữ liệu nằm trong IndexedDB của trình duyệt. Đổi trình duyệt hoặc xóa dữ liệu trang là mất, nên hãy xuất bộ thẻ ra tệp ở "Sửa bộ thẻ".

Phần Sao lưu (gồm cả tiến độ và dấu sao) đang tạm ẩn. Muốn hiện lại thì đặt `<BackupPanel />` từ `src/lib/BackupPanel.tsx` vào cuối `src/pages/Home.tsx`.

Âm thanh được tổng hợp trong `src/lib/sfx.ts`; đổi `VOLUME` để chỉnh to nhỏ.

Màu của nền sáng và nền tối nằm ở đầu `src/styles.css`. Màu mới thì thêm biến cho cả hai nền, đừng viết thẳng mã màu.

## Cấu trúc

- `src/lib/engine.ts`: chọn thẻ, sinh câu hỏi và đáp án nhiễu
- `src/lib/srs.ts`: lịch ôn, 5 mức với khoảng cách 0, 1, 3, 7, 21 ngày; tỷ lệ đúng và chuỗi đúng
- `src/lib/text.ts`: chấm câu gõ, bỏ dấu
- `src/lib/io.ts`: nhập và xuất CSV, JSON, danh sách dán
- `src/lib/session.ts`: chủ đề, bộ lọc thẻ, lượt học đang dở
- `src/lib/pause.ts`: tạm dừng bài học khi ảnh bật lên
- `src/pages/Exam.tsx`: thi thử, phiếu trả lời, bảng điểm theo chủ đề
- `src/data/tieu-hoa.json`: bộ thẻ có sẵn. Sửa tệp này thì tăng `SEED` trong `src/seed.ts`
- `src/lib/fx.ts`: hiệu ứng của các bài học, chỉnh ở đây
- `src/lib/sk.tsx`: bọc các component Sakuga (nút, ô nhập, hộp chọn, checkbox, thả tệp, hộp thoại...) cho React
- `src/sakuga/textarea.js`: ô nhiều dòng tự viết trên lõi SakugaFX
- `src/modes/`: 5 dạng học
- `vendor/sakuga-vfx/`: thư viện gốc, không sửa. Đổi tệp ở đây thì chạy `npm run sakuga` để gộp lại

Ảnh bật lên mỗi 30 giây (`src/assets/popup.webp`) đang tắt. Muốn bật lại thì đặt `<PhotoPopup />` từ `src/lib/PhotoPopup.tsx` vào `src/App.tsx`.
