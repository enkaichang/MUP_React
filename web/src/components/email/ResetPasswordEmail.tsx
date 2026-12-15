import * as React from 'react';
import { sanitizeUrl } from '@/utils/url';

interface ResetPasswordEmailProps {
  confirmationUrl: string;
}

export const ResetPasswordEmail: React.FC<Readonly<ResetPasswordEmailProps>> = ({
  confirmationUrl,
}) => {
  const safeUrl = sanitizeUrl(confirmationUrl, '#');
  return (
  <div style={{
    fontFamily: "'Helvetica Neue', Helvetica, Arial, sans-serif",
    backgroundColor: "#fcfdfe",
    padding: "40px 16px",
    minHeight: "100vh",
  }}>
    <div style={{
      width: "100%",
      maxWidth: "448px",
      background: "#ffffff",
      border: "1px solid rgba(0, 0, 0, 0.12)",
      borderRadius: "28px",
      padding: "56px 40px",
      margin: "0 auto",
      textAlign: "center",
    }}>
      {/* Logo */}
      <div style={{
        display: "inline-block",
        padding: "16px",
        background: "#ffffff",
        borderRadius: "16px",
        boxShadow: "0 1px 3px 0 rgba(0, 0, 0, 0.05)",
        marginBottom: "24px",
      }}>
        <img 
          src="https://mathematicunstoppableparty.pythonanywhere.com/static/logo.png" 
          alt="數學無法黨 Logo"
          style={{ width: "64px", height: "64px", display: "block", borderRadius: "8px" }}
        />
      </div>

      {/* Title */}
      <h1 style={{
        fontSize: "28px",
        fontWeight: 900,
        color: "#2C3E50",
        marginBottom: "32px",
        lineHeight: 1.3,
      }}>
        重設密碼
      </h1>

      {/* Subtitle */}
      <p style={{
        fontSize: "14px",
        color: "#718096",
        lineHeight: 1.7,
        marginBottom: "24px",
      }}>
        點擊下方按鈕重設您的帳號密碼。
      </p>

      {/* Reset Password Button */}
      <a 
        href={safeUrl} 
        style={{
          display: "inline-block",
          backgroundColor: "#3A7CA5",
          border: "1px solid #3A7CA5",
          color: "#ffffff",
          padding: "12px 32px",
          borderRadius: "999px",
          fontWeight: 600,
          textDecoration: "none",
        }}
      >
        重設密碼
      </a>

      {/* Link Fallback */}
      <div style={{ marginTop: "24px", wordBreak: "break-all" }}>
        <p style={{ fontSize: "12px", color: "#718096", marginBottom: "8px" }}>
          若按鈕無法點擊，請複製下方連結至瀏覽器：
        </p>
        <a href={safeUrl} style={{ color: "#3A7CA5", textDecoration: "none", fontSize: "14px" }}>
          {safeUrl}
        </a>
      </div>

      {/* Note */}
      <p style={{
        fontSize: "12px",
        color: "#a0aec0",
        marginTop: "32px",
      }}>
        若您沒有發起此請求，請忽略此郵件，您的帳號安全無虞。
      </p>

      {/* Footer */}
      <div style={{
        marginTop: "32px",
        paddingTop: "24px",
        borderTop: "1px solid #e2e8f0",
      }}>
        <p style={{ fontSize: "12px", color: "#a0aec0", marginBottom: "4px" }}>
          此郵件由數學無法黨自動發送
        </p>
        <p style={{ fontSize: "12px", color: "#a0aec0" }}>
          © 2026 數學無法黨
        </p>
      </div>
    </div>
  </div>
  );
};
