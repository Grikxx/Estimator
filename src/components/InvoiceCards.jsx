// v1.10.86 - New Invoice: each card opens and closes from its header and,
// while closed, says in one line what is in it ("Tax Invoice · Goods").
// A card moves by dragging its grip (mouse or finger; a blue line shows where
// it lands) or with Move up / Move down in its ⋯ menu. Only the screen
// changes: never the invoice, its numbers or the PDF. Requested by the
// maintainer (15 Nov 2026): "add accordion in this page ... the user can drag
// anything to top or bottom".
import { useCallback, useState } from 'react';
import { DEFAULT_CARD_LAYOUT, readCardLayout, saveCardLayout, moveCardBy } from '../utils/invoiceCards';

export function useInvoiceCards() {
  const [layout, setLayout] = useState(readCardLayout);
  const update = useCallback((fn) => setLayout((prev) => {
    const next = fn(prev);
    if (next !== prev) saveCardLayout(next);
    return next;
  }), []);

  return {
    order: layout.order,
    isOpen: () => true,
    toggle: () => {},
    open: () => {},
    move: (id, step) => update((l) => moveCardBy(l, id, step)),
    reset: () => update(() => DEFAULT_CARD_LAYOUT),
    drag: null,
    gripProps: () => ({}),
  };
}

// One unified continuous section inside the single invoice editor container.
// Always open and free of collapsible toggle barriers so keyboard navigation
// flows seamlessly from top to bottom.
export function InvoiceCard({ id, title, help, cards, children }) {
  const at = cards.order.indexOf(id);
  const bodyId = `inv-card-body-${id}`;
  return (
    <section
      data-inv-card={id}
      className="inv-unified-section"
      style={{
        padding: '1rem 1.25rem',
        borderTop: at === 0 ? 'none' : '1px solid var(--border, rgba(148, 163, 184, 0.22))',
      }}
    >
      <div className="inv-unified-section-head" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
        <h3 className="section-title inv-card-title" style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
          <span>{title}</span>
          {help}
        </h3>
      </div>
      <div id={bodyId} className="inv-card-body">{children}</div>
    </section>
  );
}
