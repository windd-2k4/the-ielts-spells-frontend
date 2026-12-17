# The IELTS Spells Frontend

## Zoom: kết nối một lần, tạo phòng và đối chiếu tên

Admin mở **Cấu hình → Kết nối Zoom** (`/settings/zoom`) để lưu kết nối trung tâm. Trong buổi học đã lưu hoặc tab **Điểm danh**, dùng **Tạo phòng cho buổi học** / **Bắt đầu lớp**. Tab **Điểm danh → Đồng bộ & đối chiếu Zoom** ưu tiên tên cần đối chiếu, có tìm kiếm và gợi ý tên gần giống; chỉ giáo viên mới xác nhận việc gán. Điểm danh nháp không còn chờ chat. CSV có thể dùng riêng; TXT là tùy chọn. Chat đến sau được giữ trong bằng chứng, không ghi đè điểm danh đã có.

Cần backend V151 và `ZOOM_SETTINGS_KEY` để lưu bí mật mã hóa; không có biến bí mật mới ở frontend. Xem [thiết lập, API và giới hạn vận hành](../the-ielts-spells-backend/docs/zoom-classroom.md). Luồng này thay thế yêu cầu chờ chat trong hướng dẫn các giai đoạn Zoom cũ bên dưới.

Kiểm thử trình duyệt: `pnpm exec playwright test -c playwright.zoom.config.ts` (API fixtures, không gọi Zoom thật); ảnh desktop/mobile được ghi ở `test-results/zoom/`. Không coi kiểm thử giao diện là xác minh tài khoản Zoom thực tế.

## Chạy main web trên máy cá nhân

`pnpm dev:main` chạy Turbopack và lưu đầu ra trong `.next-dev-turbo`, tách khỏi bản build production (`.next`). Mỗi phiên dev dựng lại đồ thị module trong bộ nhớ để tránh dùng lại dữ liệu cũ trên đĩa. Lần đầu mở trang sau khi khởi động có thể mất thêm thời gian. Khi chạy nhiều phiên QA, đặt `NEXT_DEV_DIST_DIR` riêng cho từng phiên và khác `NEXT_BUILD_DIST_DIR`.

Kiểm tra các đường dẫn kết quả và giải thích có `attemptId` bằng `pnpm exec playwright test --project=main-web e2e/student-attempt-routes-main-web.spec.ts e2e/listening-lifecycle-main-web.spec.ts`. Các ca này kiểm tra tải trực tiếp, phản hồi RSC, chuyển trang khi bài đã kết thúc và tải lại kết quả.

## Zoom Basic: vào/ra và tự gửi chat

Trong Điểm danh → Nhập file Zoom → Dữ liệu Zoom tự động, khi backend trả `mode=BASIC`, giao diện hiển thị trạng thái đang ghi nhận vào/ra hoặc chờ file chat, hướng dẫn cài/chạy chương trình Python, tải chương trình và mã kết nối 12 giờ cho đúng lần họp. Giáo viên chọn đúng folder Zoom một lần, chương trình tự gửi số tin công khai sau khi họp kết thúc; không cần Cloud Recording. Có nút thu hồi mã; cấp lại mã tự thu hồi mã cũ. File mã là thông tin riêng, không đưa vào Git/chat.

Khi máy giáo viên gửi xong, các dòng khớp duy nhất được backend tự điền nháp; màn hình đang mở tải lại bảng sau tối đa 15 giây. Tên trùng, thiếu thời gian, dòng đã sửa và bảng đã khóa được bảo vệ. Giáo viên vẫn duyệt và khóa cuối. Mỗi lần họp có UUID và folder riêng, chương trình không đoán file theo tên lớp. Chưa tự cộng nhiều lần họp Basic vào dòng điểm danh đã nhập trước.

Cần backend migration V115, `ZOOM_MODE=BASIC`, bốn webhook meeting.started/ended/participant_joined/participant_left và hai quyền meeting:read:meeting:admin, meeting:read:participant:admin. Không thêm biến môi trường hoặc khóa bí mật vào frontend. Hợp đồng bổ sung trong `packages/contracts`; chương trình tải từ `/public/zoom-basic/sync.py` và mã được cấp qua `/admin/courses/{courseId}/attendance/sessions/{sessionId}/zoom/jobs/{id}/local-chat-ticket` bằng quyền attendance.mark theo khóa.

## Đồng bộ Zoom tự động (giai đoạn 4)

Trong Điểm danh → Nhập file Zoom có phần **Dữ liệu Zoom tự động**: gắn mã cuộc họp/UUID của lần họp, xem tiến trình đồng bộ, thử lại lỗi và mở dữ liệu đã sẵn sàng vào cùng bảng xem trước. Khi xem dữ liệu API, màn hình ghi rõ nguồn tự động và không sử dụng file trên máy. Xác nhận vẫn lưu nháp; không tự chốt.

Backend cần migration V114 và cấu hình ứng dụng Zoom Server-to-Server OAuth + webhook, theo README backend. Không có secret hoặc biến frontend mới. Trạng thái “đã có cấu hình” chỉ cho biết máy chủ có đủ cấu hình, chưa xác nhận kết nối Zoom thành công. Mặc định Zoom tắt thì vẫn dùng upload file.

Admin có thể đối chiếu các sự kiện chưa gắn theo mã cuộc họp/ngày giờ và điền UUID vào đúng buổi. Giáo viên chỉ đọc/duyệt dữ liệu thuộc khóa có quyền. Sau khi gắn, chờ worker xử lý; trạng thái được tải lại mỗi 15 giây khi tab đang mở. Dữ liệu đã khóa/chỉnh sửa tiếp tục được bảo vệ.

## Nhập điểm danh từ file Zoom

Trong khóa → Điểm danh → chọn buổi → **Nhập file Zoom**. Tải chat TXT và/hoặc báo cáo participant CSV, đối chiếu tên với học viên, chọn trạng thái hoặc Bỏ qua, kiểm tra đúng buổi rồi xác nhận nhập nháp. Các tên khác nhau của cùng học viên có thể gán về cùng một người; chọn cùng trạng thái cho các tên đó. Hệ thống không ghi đè dòng đã chỉnh sửa và không cộng lại bộ file đã nhập.

Mỗi tin nhắn công khai có nội dung tính một lượt. Chưa có ngưỡng thời lượng mặc định nên trạng thái giữ Chưa đánh dấu, giáo viên duyệt. Admin cấu hình/xác nhận ngưỡng trong phần Quy tắc của khóa; không suy ra vắng từ việc không chat. Vắng có phép không nằm trong mẫu số chuyên cần.

Bảng đã khóa chỉ đọc; quản lý mở lại với lý do. Nhập file luôn lưu nháp; khi tất cả đã đánh dấu, bấm **Xác nhận và khóa**. Lưu thủ công vẫn giữ hành vi tự khóa khi đủ trạng thái. Cần backend có migration V112, V113 và các endpoint rules/imports; không có biến môi trường mới. Kết nối Zoom tự động dùng cấu hình riêng của giai đoạn 4 ở trên. File gốc từ tài khoản doanh nghiệp vẫn cần được kiểm chứng; giao diện nêu rõ định dạng hỗ trợ, lỗi không được thay bằng dữ liệu giả.

Frontend monorepo của **The IELTS Spells** — nền tảng quản lý, giảng dạy và học tập IELTS. Repository chứa hai ứng dụng triển khai độc lập nhưng dùng chung design system, kiểu dữ liệu và API client:

- **Main Web:** landing page, nội dung công khai và không gian học tập của học viên.
- **Management Web:** hệ thống vận hành dành cho Admin, Quản lý, Giáo viên và Nhân viên tuyển sinh.

> Supabase chỉ đảm nhiệm xác thực ở frontend. Dữ liệu nghiệp vụ phải đi qua Backend API, không truy vấn trực tiếp các bảng nghiệp vụ trong Supabase/PostgreSQL.

## Mục lục

- [Giới thiệu và mục tiêu](#giới-thiệu-và-mục-tiêu)
- [Vị trí trong hệ thống](#vị-trí-trong-hệ-thống)
- [Ứng dụng và đối tượng sử dụng](#ứng-dụng-và-đối-tượng-sử-dụng)
- [Công nghệ sử dụng](#công-nghệ-sử-dụng)
- [Cấu trúc dự án](#cấu-trúc-dự-án)
- [Luồng xác thực và dữ liệu](#luồng-xác-thực-và-dữ-liệu)
- [Cài đặt và chạy dự án](#cài-đặt-và-chạy-dự-án)
- [Biến môi trường](#biến-môi-trường)
- [Các lệnh thường dùng](#các-lệnh-thường-dùng)
- [Quy ước phát triển](#quy-ước-phát-triển)
- [Xử lý lỗi thường gặp](#xử-lý-lỗi-thường-gặp)

## Giới thiệu và mục tiêu

Repository cung cấp giao diện cho toàn bộ hệ sinh thái The IELTS Spells:

- Giới thiệu trung tâm, khóa học, lịch khai giảng và tiếp nhận đăng ký tư vấn.
- Cổng học viên để học, làm đề, nộp bài và theo dõi tiến độ.
- Vận hành khóa học, học viên, ghi danh, lịch học, session và điểm danh.
- Quản lý kho học liệu, media, ngân hàng đề và Reading Test Builder.
- Phân quyền giao diện theo vai trò và trạng thái tài khoản.

Mục tiêu kỹ thuật:

- Tách website công khai/cổng học viên và hệ thống quản trị để phát triển, triển khai độc lập.
- Dùng chung contract, API client, UI primitives và design tokens.
- Chỉ hiển thị dữ liệu thật từ API; nếu không có dữ liệu phải dùng empty state, không dùng dữ liệu giả dự phòng.
- Duy trì giao diện nhất quán, responsive và phù hợp nghiệp vụ trung tâm IELTS.

Theo nghiệp vụ hiện tại, **Course và Class được hợp nhất thành Course**. Mỗi khóa phụ trách một cặp kỹ năng: `LISTENING_READING` hoặc `SPEAKING_WRITING`.

## Vị trí trong hệ thống

```mermaid
flowchart LR
    Visitor["Khách vãng lai"] --> Main["Main Web :3000"]
    Student["Học viên"] --> Main
    Staff["Admin / Manager / Teacher / Admissions"] --> Management["Management Web :5174"]
    Main --> Auth["Supabase Auth"]
    Management --> Auth
    Main -->|Bearer JWT| API["Spring Boot API :8080"]
    Management -->|Bearer JWT| API
    API --> DB[("PostgreSQL")]
    API --> Storage["Local / Supabase Storage"]
```

Frontend chịu trách nhiệm hiển thị và nhập liệu. Backend là nguồn sự thật cho quy tắc nghiệp vụ, phân quyền, dữ liệu học vụ và tài nguyên.

## Ứng dụng và đối tượng sử dụng

| Thành phần | Đối tượng chính | Phạm vi |
| --- | --- | --- |
| `apps/main-web` | Khách vãng lai, học viên | Landing page, khóa học, tuyển sinh, student portal, luyện đề, bài tập và tiến độ |
| `apps/management-web` | Admin, Quản lý, Giáo viên, Tuyển sinh | Khóa học, học viên, ghi danh, lịch học, điểm danh, nhân sự, học liệu và ngân hàng đề |
| `packages/api-client` | Hai ứng dụng | HTTP client, Bearer token, chuẩn hóa lỗi và gọi Backend API |
| `packages/contracts` | Hai ứng dụng | Kiểu dữ liệu/contract dùng chung |
| `packages/design-tokens` | Hai ứng dụng | Màu sắc, typography, spacing và token thương hiệu |
| `packages/ui` | Hai ứng dụng | UI primitives và component dùng chung |

Web quản trị áp dụng mô hình **invitation-only**: Admin tạo hồ sơ và gửi lời mời; nhân sự kích hoạt tài khoản và hoàn thiện thông tin. Không có đăng ký công khai hoặc đăng nhập Google/Facebook cho nhân sự.

## Công nghệ sử dụng

| Nhóm | Công nghệ |
| --- | --- |
| Runtime | Node.js 24 |
| Package manager | pnpm 11.9 workspace |
| Ngôn ngữ | TypeScript 5.9 |
| UI core | React 19 |
| Main Web | Next.js 16 |
| Management Web | Vite 7, React Router 7 |
| Xác thực | Supabase JS 2 |
| Styling | Tailwind CSS 3.4, CSS variables, shared design tokens |
| Icon | Phosphor Icons |
| Kiểm tra tĩnh | TypeScript typecheck |

## Cấu trúc dự án

```text
the-ielts-spells-frontend/
├── apps/
│   ├── main-web/                 # Next.js: public site và student portal
│   │   └── src/app/              # App Router, pages, layouts và global styles
│   └── management-web/           # React + Vite: management portal
│       └── src/
│           ├── auth/             # Session, callback, route protection
│           ├── components/       # Component theo ứng dụng
│           ├── layout/           # Shell, sidebar và page layout
│           ├── lib/              # API, Supabase client, utilities
│           └── pages/            # Các trang nghiệp vụ
├── packages/
│   ├── api-client/               # API client dùng chung
│   ├── contracts/                # DTO/type dùng chung
│   ├── design-tokens/            # Token giao diện
│   └── ui/                       # Component dùng chung
├── DESIGN.md                     # Quy chuẩn giao diện
├── AGENTS.md                     # Workflow cho AI/cộng tác viên
├── pnpm-workspace.yaml
└── package.json
```

## Luồng xác thực và dữ liệu

1. Người dùng đăng nhập qua Supabase Auth.
2. Frontend nhận Supabase access token.
3. API client gửi `Authorization: Bearer <token>`.
4. Spring Boot xác minh JWT, vai trò và quyền.
5. Backend thực thi nghiệp vụ và trả dữ liệu.

Main Web cung cấp các route xác thực học viên:

- `/student/login`: đăng nhập bằng email, Google hoặc Facebook.
- `/student/register`: tự đăng ký tài khoản học viên.
- `/student/auth/callback`: hoàn tất email confirmation hoặc OAuth, sau đó đồng bộ hồ sơ học viên với backend.

Quy tắc an toàn:

- `main-web` có thể hỗ trợ phương thức đăng nhập phù hợp cho học viên.
- `management-web` chỉ dành cho nhân sự đã được mời và kích hoạt.
- Không đặt `service_role key`, database password hoặc backend secret trong frontend.
- Biến `NEXT_PUBLIC_*` và `VITE_*` xuất hiện trong bundle trình duyệt nên chỉ được chứa cấu hình công khai.

## Cài đặt và chạy dự án

### Yêu cầu môi trường

- Node.js 24.x
- pnpm 11.9.x
- Backend chạy tại `http://localhost:8080`
- Supabase project đã cấu hình Authentication

Nếu chưa có đúng phiên bản pnpm:

```bash
corepack enable
corepack prepare pnpm@11.9.0 --activate
```

### 1. Clone và cài dependencies

```bash
git clone <frontend-repository-url>
cd the-ielts-spells-frontend
pnpm install --frozen-lockfile
```

### 2. Tạo file cấu hình

Management Web đọc biến môi trường từ thư mục gốc workspace; Main Web đọc `.env.local` trong thư mục ứng dụng.

PowerShell:

```powershell
Copy-Item .env.example .env.local
Copy-Item .env.example apps/main-web/.env.local
```

Bash:

```bash
cp .env.example .env.local
cp .env.example apps/main-web/.env.local
```

Cập nhật URL Supabase và anon/publishable key trong hai file vừa tạo.

Trong Supabase Dashboard:

1. Bật Email và các OAuth provider muốn hiển thị, hiện giao diện hỗ trợ Google và Facebook.
2. Thêm `http://localhost:3000/student/auth/callback` và URL production tương ứng vào Redirect URLs.
3. Bật `public.custom_access_token_hook` tại Authentication > Hooks để JWT nhận role từ `public.user_roles`.

### 3. Chạy ứng dụng

Terminal 1:

```bash
pnpm dev:main
```

Main Web: [http://localhost:3000](http://localhost:3000)

Terminal 2:

```bash
pnpm dev:management
```

Management Web: [http://localhost:5174](http://localhost:5174)

## Biến môi trường

| Biến | Ứng dụng | Ý nghĩa |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | Main Web | Base URL Backend API |
| `NEXT_PUBLIC_SUPABASE_URL` | Main Web | URL Supabase project |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Main Web | Anon/publishable key |
| `VITE_API_URL` | Management Web | Base URL Backend API |
| `VITE_SUPABASE_URL` | Management Web | URL Supabase project |
| `VITE_SUPABASE_ANON_KEY` | Management Web | Anon/publishable key |

Ví dụ local:

```dotenv
NEXT_PUBLIC_API_URL=http://localhost:8080
VITE_API_URL=http://localhost:8080
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<publishable-or-anon-key>
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<publishable-or-anon-key>
```

Không commit `.env` hoặc `.env.local`.

## Các lệnh thường dùng

| Lệnh | Chức năng |
| --- | --- |
| `pnpm dev:main` | Chạy Main Web development |
| `pnpm dev:management` | Chạy Management Web development |
| `pnpm typecheck` | Kiểm tra TypeScript toàn workspace |
| `pnpm build` | Build tất cả package và ứng dụng |

Chạy riêng:

```bash
pnpm --filter @ielts/main-web build
pnpm --filter @ielts/management-web build
pnpm --filter @ielts/management-web typecheck
```

Trước Pull Request:

```bash
pnpm typecheck
pnpm build
```

Repository chưa chuẩn hóa test runner chung; thay đổi luồng nghiệp vụ cần được kiểm tra thủ công bên cạnh typecheck và build.

## Quy ước phát triển

- Đọc `AGENTS.md` trước khi sửa code và `DESIGN.md` trước khi đổi giao diện.
- Giữ ranh giới giữa hai app và các package dùng chung.
- UI dùng lại đặt trong `packages/ui`; contract dùng chung đặt trong `packages/contracts`.
- Ưu tiên design token, không hard-code màu/spacing khi token đã tồn tại.
- Không dùng dữ liệu giả để che lỗi API; thể hiện loading, empty và error state đúng.
- Ẩn nút theo quyền chỉ là UX; backend vẫn thực thi authorization cuối cùng.
- Không ghi JWT, secret hoặc thông tin nhạy cảm vào source/log.
- Thay đổi API phải đồng bộ contract và kiểm tra cả hai app liên quan.

## Xử lý lỗi thường gặp

### Chưa cấu hình Supabase

Kiểm tra đúng vị trí `.env.local`, đúng tên biến và khởi động lại dev server.

### API trả 401 hoặc 403

- `401`: token thiếu/hết hạn; đăng xuất và đăng nhập lại.
- `403`: tài khoản không có role/quyền phù hợp hoặc chưa kích hoạt.
- Xác nhận frontend và backend dùng cùng Supabase project.

### CORS bị chặn

Thêm `http://localhost:3000` và `http://localhost:5174` vào `CORS_ALLOWED_ORIGINS` của backend rồi khởi động lại backend.

### Không tải được dữ liệu

- Kiểm tra [http://localhost:8080/actuator/health](http://localhost:8080/actuator/health).
- Kiểm tra `NEXT_PUBLIC_API_URL` hoặc `VITE_API_URL`.
- Xem status code và response thật trong Network tab; không thay bằng mock data.

## Đóng góp

1. Tạo branch theo phạm vi thay đổi.
2. Chỉ sửa module/package liên quan.
3. Chạy typecheck và build.
4. Kiểm tra thủ công luồng người dùng bị ảnh hưởng.
5. Ghi rõ thay đổi API, UI, quyền truy cập và cách kiểm thử trong Pull Request.

Xem [AGENTS.md](./AGENTS.md) để nắm workflow phối hợp giữa các agent AI và thành viên dự án.

## Triển khai production

CI chạy test, typecheck và build trên Pull Request/main. Cách cấu hình và chạy deploy Main Web + Management Web qua GitHub Actions xem tại [docs/deployment.md](docs/deployment.md).

## Adaptive Learning Studio

Management mở `/adaptive-learning/overview` cho Admin/Admissions; chỉnh sửa mô hình, ánh xạ, sandbox và audit dành cho Admin. Hồ sơ học viên chỉ giữ tóm tắt và liên kết mở Studio theo học viên. Main web giữ mục “Spellie & Lỗi sai” trong nhóm bộ lọc của Bài tập.

Studio sử dụng API thật dưới `/admin/adaptive-learning/studio`, cần backend có migration V125. Không đổi thuật toán Reading `weighted-average-v1`, không quy mastery sang IELTS Band. Xem [khảo sát và đối chiếu thiết kế](docs/adaptive-studio-audit.md) và [báo cáo triển khai/kiểm chứng](docs/adaptive-studio-acceptance.md) để biết contract, quyền, cách chạy QA và giới hạn dữ liệu.

## Hành trình học tập cùng Spellie

Giữ nguyên mục Tiến độ và `/student/progress` mở lịch sử làm bài tại `/student/history`. Hành trình Spellie ở `/student/journey`, mở từ mục “Spellie & Lỗi sai” trong Bài tập, gồm Hôm nay, Bản đồ kỹ năng, Bài luyện đề xuất, Sổ tay lỗi sai và Tiến bộ thích ứng. Không thay thế lịch sử hoặc thay đổi luồng giao/nộp bài.

Phase B dùng Spellie 2D hiện hữu và lời hướng dẫn theo dữ kiện; không gọi LLM để suy đoán lỗi sai. Cần backend có các endpoint `/student/adaptive-learning/journey/refresh`, `/mistakes`, `/mistakes/items`, `/mistakes/review`, `/decisions`. Xem [báo cáo Phase B và cách chạy QA](docs/spellie-learning-journey.md). `scripts/qa-adaptive-learning.mjs` chuyển sang bộ regression student mới; auth/HMR Management vẫn kiểm tra bằng `scripts/qa-adaptive-studio.mjs`.
