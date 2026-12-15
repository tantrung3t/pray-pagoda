/** Third-party asset attributions ("Ghi công"), opened from the settings menu. */

import type { ReactNode } from 'react'

const CC_BY_4 = 'http://creativecommons.org/licenses/by/4.0/'

function A({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  )
}

export function CreditsPanel({ onClose }: { onClose: () => void }) {
  return (
    <div className="modal-backdrop credits-backdrop" onClick={onClose}>
      <div className="modal credits" role="dialog" aria-modal="true" aria-labelledby="credits-title" onClick={(e) => e.stopPropagation()}>
        <button className="close" aria-label="Đóng" onClick={onClose}>
          ×
        </button>
        <h2 id="credits-title">Ghi công</h2>
        <p className="credits-intro">Ngôi chùa được dựng với sự giúp đỡ của những tác phẩm sau. Xin chân thành cảm ơn các tác giả.</p>
        <ul className="credits-list">
          <li>
            <strong>Đầu và khuôn mặt sư trụ trì</strong>
            <span>
              "Monk" (<A href="https://skfb.ly/6Uty8">https://skfb.ly/6Uty8</A>) by creator424 is licensed under Creative Commons Attribution (
              <A href={CC_BY_4}>{CC_BY_4}</A>).
            </span>
          </li>
          <li>
            <strong>Nhân vật và chuyển động</strong>
            <span>
              Nhân vật khách và chú tiểu được dựng riêng cho dự án; khung xương và các động tác từ{' '}
              <A href="https://www.mixamo.com/">Adobe Mixamo</A>.
            </span>
          </li>
          <li>
            <strong>Chất liệu bề mặt</strong>
            <span>
              Gạch, đá, ngói, gỗ, vữa, cỏ, đất, vỏ cây từ <A href="https://ambientcg.com/">ambientCG</A> (CC0).
            </span>
          </li>
          <li>
            <strong>Cây cối và đá</strong>
            <span>
              Cây phượng tím, bụi cây, dương xỉ và đá từ <A href="https://polyhaven.com/">Poly Haven</A> (CC0).
            </span>
          </li>
          <li>
            <strong>Mặt nước</strong>
            <span>
              Bản đồ pháp tuyến mặt nước từ ví dụ của <A href="https://threejs.org/">three.js</A> (MIT).
            </span>
          </li>
          <li>
            <strong>Tượng Phật</strong>
            <span>Mô hình do chủ dự án tự dựng.</span>
          </li>
          {/* TODO: credit the Quan Âm statue (public/models/quan_am*.glb) once its source and licence are known */}
          <li>
            <strong>Phông chữ</strong>
            <span>
              <A href="https://fonts.google.com/noto/specimen/Noto+Serif">Noto Serif</A> (© The Noto Project Authors), giấy phép{' '}
              <A href="https://openfontlicense.org">SIL Open Font License 1.1</A>.
            </span>
          </li>
          <li>
            <strong>Chữ Hán trên hoành phi, câu đối</strong>
            <span>
              Phông <A href="https://fonts.google.com/noto/specimen/Noto+Serif+TC">Noto Serif TC</A> (© Adobe), giấy phép{' '}
              <A href="https://openfontlicense.org">SIL Open Font License 1.1</A>; chỉ giữ lại các chữ được dùng.
            </span>
          </li>
          <li>
            <strong>Âm thanh</strong>
            <span>Tiếng chuông, mõ và nhạc thiền được tổng hợp trực tiếp trong trình duyệt.</span>
          </li>
        </ul>
        <button className="action credits-done" onClick={onClose}>
          Đóng
        </button>
      </div>
    </div>
  )
}
