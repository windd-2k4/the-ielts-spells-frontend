import { Link } from "react-router-dom";
import { ArrowRight, GearSix, Robot, VideoCamera } from "@phosphor-icons/react";
import "./SettingsPage.css";

export function SettingsPage() {
  return <div className="ai-settings settings-home">
    <header className="ai-settings-heading"><div><h1><GearSix size={26} />Cấu hình</h1><p>Quản lý các thiết lập và dịch vụ dùng chung trong hệ thống.</p></div></header>
    <section aria-labelledby="settings-integrations"><h2 id="settings-integrations" className="settings-group-title">Tích hợp & dịch vụ</h2>
      <Link className="settings-category" to="/settings/ai"><span className="ai-feature-icon"><Robot size={26} /></span><div><h2>Cấu hình AI</h2><p>Nhà cung cấp, API key, model theo chức năng và lịch sử thay đổi.</p><small>Chỉ dành cho Admin</small></div><ArrowRight size={22} /></Link>
      <Link className="settings-category" to="/settings/zoom"><span className="ai-feature-icon"><VideoCamera size={26} /></span><div><h2>Kết nối Zoom</h2><p>Tài khoản chủ trì, tạo phòng theo buổi học và tự động điểm danh.</p><small>Chỉ dành cho Admin</small></div><ArrowRight size={22} /></Link>
    </section>
  </div>;
}
