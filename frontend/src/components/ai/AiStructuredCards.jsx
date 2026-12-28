import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ShoppingBag,
  Star,
  Truck,
  ShieldAlert,
  CheckCircle2,
  XCircle,
  ExternalLink,
  BookOpen,
} from 'lucide-react';
import { useCartStore } from '../../store/useStore';
import { confirmAiAction } from '../../utils/aiApi';

export const AiStructuredCards = ({ cards = [], citations = [], pendingAction = null, isLight = false }) => {
  const { addToCart } = useCartStore();
  const [actionState, setActionState] = useState(pendingAction?.status || 'pending');
  const [actionBusy, setActionBusy] = useState(false);
  const [actionFeedback, setActionFeedback] = useState('');

  const handleConfirmDecision = async (decision) => {
    if (!pendingAction?.actionId || actionBusy) return;
    setActionBusy(true);
    try {
      const res = await confirmAiAction(pendingAction.actionId, decision);
      setActionState(res?.data?.status || (decision === 'cancel' ? 'cancelled' : 'confirmed'));
      setActionFeedback(res?.data?.result?.message || (decision === 'cancel' ? 'Cancelled.' : 'Confirmed.'));
    } catch (err) {
      setActionFeedback(err.message || 'Could not process confirmation.');
    } finally {
      setActionBusy(false);
    }
  };

  const cardSurface = isLight
    ? 'bg-white border-neutral-200 text-neutral-900'
    : 'bg-[#16181d] border-neutral-800 text-neutral-100';

  const mutedText = isLight ? 'text-neutral-600' : 'text-neutral-400';

  return (
    <div className="space-y-3 mt-2.5">
      {cards.map((card, cIdx) => {
        if ((card.type === 'product_list' || card.type === 'product_cards') && Array.isArray(card.products) && card.products.length > 0) {
          return (
            <div key={cIdx} className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {card.products.slice(0, 6).map((prod) => (
                <div
                  key={prod.id}
                  className={`rounded-2xl border p-3 flex gap-3 items-center shadow-sm ${cardSurface}`}
                >
                  <Link
                    to={`/product/${prod.catalogId || prod.id}`}
                    className={`w-16 h-16 rounded-xl flex items-center justify-center shrink-0 overflow-hidden p-1.5 ${
                      isLight ? 'bg-neutral-100' : 'bg-neutral-900'
                    }`}
                  >
                    <img
                      src={prod.image}
                      alt={prod.title}
                      className="max-h-full max-w-full object-contain"
                    />
                  </Link>
                  <div className="flex-1 min-w-0">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-amber-500 truncate">
                      {prod.brand}
                    </div>
                    <Link
                      to={`/product/${prod.catalogId || prod.id}`}
                      className="text-xs font-bold hover:text-amber-400 line-clamp-2 leading-snug block"
                    >
                      {prod.title}
                    </Link>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-xs font-black text-amber-400">
                        ₹{Number(prod.price || 0).toLocaleString()}
                      </span>
                      {prod.rating > 0 && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] text-amber-400 font-semibold">
                          <Star size={10} className="fill-amber-400" />
                          {prod.rating}
                        </span>
                      )}
                    </div>
                    {prod.matchReason && (
                      <p className={`text-[10px] mt-0.5 line-clamp-1 ${mutedText}`}>{prod.matchReason}</p>
                    )}
                    <div className="flex items-center gap-2 mt-2">
                      <button
                        type="button"
                        onClick={() =>
                          addToCart({
                            id: prod.catalogId || prod.id,
                            title: prod.title,
                            brand: prod.brand,
                            category: prod.category,
                            price: prod.price,
                            originalPrice: prod.originalPrice,
                            image: prod.image,
                          })
                        }
                        className="bg-amber-400 hover:bg-amber-500 text-neutral-950 font-bold text-[10px] px-2.5 py-1 rounded-lg inline-flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <ShoppingBag size={11} />
                        <span>Add to Bag</span>
                      </button>
                      <Link
                        to={`/product/${prod.catalogId || prod.id}`}
                        className={`text-[10px] font-semibold inline-flex items-center gap-0.5 hover:text-amber-400 ${mutedText}`}
                      >
                        <span>View</span>
                        <ExternalLink size={10} />
                      </Link>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          );
        }

        if (card.type === 'product_comparison' && Array.isArray(card.comparison) && card.comparison.length >= 2) {
          return (
            <div key={cIdx} className={`rounded-2xl border p-3 overflow-x-auto ${cardSurface}`}>
              <div className="text-[10px] font-bold uppercase tracking-wider text-amber-400 mb-2">
                Side-by-Side Comparison
              </div>
              <table className="w-full text-[11px] text-left border-collapse min-w-[360px]">
                <thead>
                  <tr className={isLight ? 'border-b border-neutral-200' : 'border-b border-neutral-800'}>
                    <th className={`py-1.5 pr-2 font-semibold ${mutedText}`}>Feature</th>
                    {card.comparison.map((item) => (
                      <th key={item.id} className="py-1.5 px-2 font-bold">
                        {item.title}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-800/40">
                  <tr>
                    <td className={`py-1.5 pr-2 font-semibold ${mutedText}`}>Brand</td>
                    {card.comparison.map((item) => (
                      <td key={item.id} className="py-1.5 px-2">{item.brand}</td>
                    ))}
                  </tr>
                  <tr>
                    <td className={`py-1.5 pr-2 font-semibold ${mutedText}`}>Price</td>
                    {card.comparison.map((item) => (
                      <td key={item.id} className="py-1.5 px-2 font-black text-amber-400">
                        ₹{Number(item.price || 0).toLocaleString()}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className={`py-1.5 pr-2 font-semibold ${mutedText}`}>Rating</td>
                    {card.comparison.map((item) => (
                      <td key={item.id} className="py-1.5 px-2">{item.rating}★ ({item.reviewsCount})</td>
                    ))}
                  </tr>
                  <tr>
                    <td className={`py-1.5 pr-2 font-semibold ${mutedText}`}>Stock</td>
                    {card.comparison.map((item) => (
                      <td key={item.id} className="py-1.5 px-2">
                        {item.inStock ? 'In Stock' : 'Out of Stock'}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          );
        }

        if ((card.type === 'order_tracking' || card.type === 'order_list') && Array.isArray(card.orders) && card.orders.length > 0) {
          return (
            <div key={cIdx} className="space-y-2">
              {card.orders.slice(0, 5).map((ord) => (
                <div key={ord.orderId} className={`rounded-2xl border p-3 ${cardSurface}`}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Truck size={14} className="text-amber-400 shrink-0" />
                      <span className="text-xs font-black">Order #{ord.orderId}</span>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                      {ord.status}
                    </span>
                  </div>
                  <div className={`text-[11px] mt-1.5 flex flex-wrap gap-x-4 gap-y-1 ${mutedText}`}>
                    <span>Total: ₹{Number(ord.totalPrice || 0).toLocaleString()}</span>
                    {ord.trackingNumber && <span>AWB: {ord.trackingNumber}</span>}
                    {ord.returnRequest?.status && ord.returnRequest.status !== 'None' && (
                      <span className="text-amber-400">Return: {ord.returnRequest.status}</span>
                    )}
                  </div>
                  <Link
                    to={`/track-order?orderId=${encodeURIComponent(ord.orderId)}`}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-400 hover:text-amber-300 mt-2"
                  >
                    <span>Open Shipment Tracker</span>
                    <ExternalLink size={11} />
                  </Link>
                </div>
              ))}
            </div>
          );
        }

        return null;
      })}

      {pendingAction && (
        <div
          className={`rounded-2xl border p-3.5 ${
            isLight
              ? 'bg-amber-50 border-amber-300 text-neutral-900'
              : 'bg-amber-500/10 border-amber-500/40 text-neutral-100'
          }`}
        >
          <div className="flex items-start gap-2.5">
            <ShieldAlert size={16} className="text-amber-400 shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="text-xs font-bold">Confirmation Required</p>
              <p className={`text-[11px] mt-0.5 ${mutedText}`}>{pendingAction.summary}</p>
              {actionState === 'pending' ? (
                <div className="flex items-center gap-2 mt-2.5">
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => handleConfirmDecision('confirm')}
                    className="bg-amber-400 hover:bg-amber-500 disabled:opacity-50 text-neutral-950 font-bold text-[11px] px-3 py-1.5 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                  >
                    <CheckCircle2 size={12} />
                    <span>{actionBusy ? 'Processing...' : 'Confirm'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => handleConfirmDecision('cancel')}
                    className={`border font-semibold text-[11px] px-3 py-1.5 rounded-lg inline-flex items-center gap-1 cursor-pointer ${
                      isLight
                        ? 'border-neutral-300 bg-white hover:bg-neutral-100 text-neutral-700'
                        : 'border-neutral-700 bg-neutral-900 hover:bg-neutral-800 text-neutral-300'
                    }`}
                  >
                    <XCircle size={12} />
                    <span>Cancel</span>
                  </button>
                </div>
              ) : (
                <p className="text-[11px] font-semibold text-amber-400 mt-2">
                  {actionFeedback || `Status: ${actionState}`}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {Array.isArray(citations) && citations.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span className={`text-[10px] font-semibold inline-flex items-center gap-1 ${mutedText}`}>
            <BookOpen size={10} />
            Sources:
          </span>
          {citations.map((c, idx) => (
            <span
              key={idx}
              className={`text-[10px] px-2 py-0.5 rounded-full border ${
                isLight
                  ? 'bg-neutral-100 border-neutral-300 text-neutral-700'
                  : 'bg-neutral-900 border-neutral-800 text-neutral-400'
              }`}
            >
              {c.source || c.title}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
