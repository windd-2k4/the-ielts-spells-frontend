import { createApiClient } from "@ielts/api-client";
import type { CreateConsultationRequest, ConsultationReceipt } from "@ielts/contracts";

export interface ConsultationFormData {
  fullName: string;
  phone: string;
  email: string;
  currentBand: string;
  targetBand: string;
  course: string;
  notes: string;
}

const publicApi = createApiClient(process.env.NEXT_PUBLIC_API_URL || "http://localhost:8081/api/v1");

export function consultationPayload(form: ConsultationFormData): CreateConsultationRequest {
  const fullName = form.fullName.trim();
  const phone = form.phone.replace(/[\s().-]/g, "");
  if (!fullName || fullName.length > 150) throw new Error("Vui lòng nhập họ tên từ 1 đến 150 ký tự.");
  if (!/^\+?\d{9,15}$/.test(phone)) throw new Error("Vui lòng nhập số điện thoại hợp lệ (9 đến 15 chữ số).");
  if (form.notes.trim().length > 2000) throw new Error("Ghi chú không được vượt quá 2.000 ký tự.");
  return {
    fullName, phone, email: form.email.trim() || null,
    currentLevel: form.currentBand,
    targetBand: Number(form.targetBand.replace(/\+$/, "")),
    interestedProgram: form.course,
    notes: form.notes.trim() || null,
  };
}

export function submitConsultation(form: ConsultationFormData): Promise<ConsultationReceipt> {
  return publicApi<ConsultationReceipt>("/public/leads", {
    method: "POST", body: JSON.stringify(consultationPayload(form)),
  });
}
