import React, { memo } from 'react';
import { createPortal } from 'react-dom';
import { QRCodeSVG } from 'qrcode.react';
import { BRAND } from '../data/menuData';
import { formatBRL } from '../utils/catalogLogic';
import {
  formatOrderDateTimeBR,
  getOriginLabel,
  MesaDoc,
  PedidoDoc,
} from '../utils/comandasLogic';

export type PrintJob =
  | { kind: 'cozinha'; order: PedidoDoc }
  | { kind: 'delivery'; order: PedidoDoc; siteUrl: string }
  | { kind: 'mesa-qr'; mesa: MesaDoc; tableUrl: string };

interface PrintTicketPortalProps {
  job: PrintJob | null;
}

export const PrintTicketPortal = memo(function PrintTicketPortal({
  job,
}: PrintTicketPortalProps) {
  if (typeof document === 'undefined') return null;

  return createPortal(
    <div id="arcon-print-root" className="arcon-print-only" aria-hidden={!job}>
      {job?.kind === 'cozinha' && (
        <div className="arcon-ticket">
          <div className="arcon-ticket-center arcon-ticket-header">
            <div className="arcon-ticket-brand">{BRAND.fullName}</div>
            <div className="arcon-ticket-title">COMANDA DE COZINHA</div>
          </div>

          <div className="arcon-ticket-divider" />

          <div className="arcon-ticket-meta">
            <div>
              <strong>PEDIDO:</strong> {job.order.codigo}
            </div>
            <div>
              <strong>ORIGEM:</strong> {getOriginLabel(job.order).toUpperCase()}
            </div>
            <div>
              <strong>HORA:</strong> {formatOrderDateTimeBR(job.order.createdAtMs)}
            </div>
            {job.order.clienteNome &&
              job.order.clienteNome !== job.order.mesaNome && (
                <div>
                  <strong>CLIENTE:</strong> {job.order.clienteNome}
                </div>
              )}
          </div>

          <div className="arcon-ticket-divider" />

          <div className="arcon-ticket-section-label">ITENS PARA PREPARO</div>
          <div className="arcon-ticket-items">
            {job.order.itens.map((item, idx) => (
              <div key={`${item.itemId}-${idx}`} className="arcon-ticket-item">
                <div className="arcon-ticket-item-title">
                  {item.quantity}x {item.name}
                  {item.variantLabel ? ` (${item.variantLabel})` : ''}
                </div>
                {item.includedSauce && (
                  <div className="arcon-ticket-item-sub">
                    • Molho: {item.includedSauce}
                  </div>
                )}
                {item.extras.length > 0 && (
                  <div className="arcon-ticket-item-sub">
                    • Extras: {item.extras.map((e) => e.name).join(', ')}
                  </div>
                )}
                {item.notes && (
                  <div className="arcon-ticket-item-note">
                    ★ OBS: {item.notes}
                  </div>
                )}
              </div>
            ))}
          </div>

          {job.order.observacoesGerais && (
            <>
              <div className="arcon-ticket-divider" />
              <div className="arcon-ticket-note-box">
                <strong>OBSERVAÇÃO GERAL:</strong>
                <div>{job.order.observacoesGerais}</div>
              </div>
            </>
          )}

          <div className="arcon-ticket-divider" />
          <div className="arcon-ticket-center arcon-ticket-foot">
            Arcon Burguer — Ordem de Chegada
          </div>
        </div>
      )}

      {job?.kind === 'delivery' && (
        <div className="arcon-ticket">
          <div className="arcon-ticket-center arcon-ticket-header">
            <div className="arcon-ticket-brand">{BRAND.fullName}</div>
            <div className="arcon-ticket-title">
              {job.order.modalidadeDelivery === 'retirada'
                ? 'COMANDA DE RETIRADA'
                : 'COMANDA DE DELIVERY'}
            </div>
          </div>

          <div className="arcon-ticket-divider" />

          <div className="arcon-ticket-meta">
            <div>
              <strong>PEDIDO:</strong> {job.order.codigo}
            </div>
            <div>
              <strong>DATA/HORA:</strong> {formatOrderDateTimeBR(job.order.createdAtMs)}
            </div>
            <div>
              <strong>CLIENTE:</strong> {job.order.clienteNome || 'Não informado'}
            </div>
            {job.order.whatsappCliente && (
              <div>
                <strong>WHATSAPP:</strong> {job.order.whatsappCliente}
              </div>
            )}
            <div>
              <strong>TIPO:</strong>{' '}
              {job.order.modalidadeDelivery === 'retirada'
                ? 'Retirada no Local'
                : 'Delivery (Entrega)'}
            </div>
            {job.order.modalidadeDelivery !== 'retirada' && job.order.endereco && (
              <div>
                <strong>ENDEREÇO:</strong> {job.order.endereco}
              </div>
            )}
            <div>
              <strong>PAGAMENTO:</strong> {job.order.formaPagamento || 'A combinar'}
            </div>
            {job.order.formaPagamento === 'Dinheiro' && (
              <div>
                <strong>TROCO:</strong>{' '}
                {job.order.trocoPara
                  ? `Para R$ ${job.order.trocoPara}`
                  : 'Não precisa'}
              </div>
            )}
          </div>

          <div className="arcon-ticket-divider" />

          <div className="arcon-ticket-section-label">ITENS DO PEDIDO</div>
          <div className="arcon-ticket-items">
            {job.order.itens.map((item, idx) => (
              <div key={`${item.itemId}-${idx}`} className="arcon-ticket-item">
                <div className="arcon-ticket-row">
                  <span className="arcon-ticket-item-title">
                    {item.quantity}x {item.name}
                    {item.variantLabel ? ` (${item.variantLabel})` : ''}
                  </span>
                  <span className="arcon-ticket-price">
                    {formatBRL(item.lineTotal)}
                  </span>
                </div>
                {item.includedSauce && (
                  <div className="arcon-ticket-item-sub">
                    • Molho: {item.includedSauce}
                  </div>
                )}
                {item.extras.length > 0 && (
                  <div className="arcon-ticket-item-sub">
                    • Extras: {item.extras.map((e) => e.name).join(', ')}
                  </div>
                )}
                {item.notes && (
                  <div className="arcon-ticket-item-note">
                    ★ Obs: {item.notes}
                  </div>
                )}
              </div>
            ))}
          </div>

          {job.order.observacoesGerais && (
            <>
              <div className="arcon-ticket-divider" />
              <div className="arcon-ticket-note-box">
                <strong>OBS.:</strong> {job.order.observacoesGerais}
              </div>
            </>
          )}

          <div className="arcon-ticket-divider" />
          <div className="arcon-ticket-total-row">
            <span>SUBTOTAL</span>
            <span>{formatBRL(job.order.total)}</span>
          </div>
          {job.order.modalidadeDelivery !== 'retirada' && (
            <div className="arcon-ticket-small">
              * Taxa de entrega confirmada no WhatsApp.
            </div>
          )}

          <div className="arcon-ticket-divider" />

          <div className="arcon-ticket-center arcon-ticket-qr-block">
            <div className="arcon-ticket-qr-caption">
              PEÇA ONLINE NO NOSSO CARDÁPIO DIGITAL
            </div>
            <div className="arcon-ticket-qr-wrap">
              <QRCodeSVG
                value={job.siteUrl}
                size={128}
                level="M"
                bgColor="#FFFFFF"
                fgColor="#000000"
              />
            </div>
            <div className="arcon-ticket-url">{job.siteUrl}</div>
            <div className="arcon-ticket-foot">
              Obrigado pela preferência! • {BRAND.instagramHandle}
            </div>
          </div>
        </div>
      )}

      {job?.kind === 'mesa-qr' && (
        <div className="arcon-ticket arcon-ticket-mesa">
          <div className="arcon-ticket-center arcon-ticket-header">
            <div className="arcon-ticket-brand">{BRAND.fullName}</div>
            <div className="arcon-ticket-mesa-name">
              {job.mesa.nome.toUpperCase()}
            </div>
            {job.mesa.tipo === 'conjunta' &&
              job.mesa.mesasOriginaisNomes.length > 0 && (
                <div className="arcon-ticket-small">
                  União de: {job.mesa.mesasOriginaisNomes.join(' + ')}
                </div>
              )}
          </div>

          <div className="arcon-ticket-divider" />

          <div className="arcon-ticket-center arcon-ticket-qr-block">
            <div className="arcon-ticket-qr-wrap">
              <QRCodeSVG
                value={job.tableUrl}
                size={184}
                level="M"
                bgColor="#FFFFFF"
                fgColor="#000000"
              />
            </div>
            <div className="arcon-ticket-qr-caption">
              APONTE A CÂMERA DO CELULAR PARA VER O CARDÁPIO E FAZER SEU PEDIDO
            </div>
            <div className="arcon-ticket-url">{job.tableUrl}</div>
          </div>

          <div className="arcon-ticket-divider" />
          <div className="arcon-ticket-center arcon-ticket-foot">
            {BRAND.fullName} • {BRAND.slogan}
          </div>
        </div>
      )}
    </div>,
    document.body
  );
});
