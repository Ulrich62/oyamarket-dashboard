"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { StatusBadge } from "@/components/ui/badge";
import { updateOrderStatus, updateOrder, deleteOrder, assignOrderDelivery } from "@/lib/actions/orders";
import { formatXOF, formatDate, ORDER_STATUS_CONFIG } from "@/lib/constants";
import { Phone, MapPin, Package, Pencil, Check, X, Trash2, ChevronDown, User, MessageCircle, Truck, FileText, Clock } from "lucide-react";
import { cn, formatWhatsAppPhone } from "@/lib/utils";
import { OrderStatus, Role } from "@prisma/client";
import type { Order, OrderItem, Product, ProductPack } from "@prisma/client";

export interface DeliveryAgentItem {
  id: string;
  userId: string;
  role: Role;
  user: {
    id: string;
    name: string | null;
    email: string | null;
    phone: string | null;
  };
}

type OrderWithItems = Order & {
  items: (OrderItem & {
    product: Pick<Product, "id" | "name" | "imageUrl" | "price" | "slug">;
    pack?: ProductPack | null;
  })[];
};

interface OrderDetailProps {
  order: OrderWithItems;
  deliveryAgents?: DeliveryAgentItem[];
  currentUserRole?: Role;
}

const STATUS_OPTIONS = Object.entries(ORDER_STATUS_CONFIG).map(([value, cfg]) => ({
  value,
  label: cfg.label,
}));

export function OrderDetail({
  order,
  deliveryAgents,
  currentUserRole = "STAFF",
}: OrderDetailProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [isDeleting, startDeleteTransition] = useTransition();
  const [isAssigning, startAssignTransition] = useTransition();

  const [assignedDriverId, setAssignedDriverId] = useState<string | null>(
    order.assignedToId || null
  );

  // Inline editing states
  const [editing, setEditing] = useState<string | null>(null);
  const [tempValues, setTempValues] = useState({
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    quartier: order.quartier ?? "",
    notes: order.notes ?? "",
  });
  const [statusDropdown, setStatusDropdown] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [pendingStatusModal, setPendingStatusModal] = useState(false);
  const [pendingNote, setPendingNote] = useState(order.notes ?? "");
  const [noteError, setNoteError] = useState("");

  const startEdit = (field: string) => {
    setEditing(field);
  };

  const cancelEdit = () => {
    setEditing(null);
    setTempValues({
      customerName: order.customerName,
      customerPhone: order.customerPhone,
      quartier: order.quartier ?? "",
      notes: order.notes ?? "",
    });
  };

  const saveField = (field: string) => {
    startTransition(async () => {
      const result = await updateOrder(order.id, {
        [field]: tempValues[field as keyof typeof tempValues],
      });
      if ("error" in result && result.error) {
        toast.error(result.error);
      } else {
        toast.success("Modifié");
        setEditing(null);
        router.refresh();
      }
    });
  };

  const handleStatusSelect = (newStatus: OrderStatus) => {
    setStatusDropdown(false);
    if (newStatus === "PENDING_CONFIRMATION") {
      setPendingNote(order.notes ?? "");
      setNoteError("");
      setPendingStatusModal(true);
      return;
    }
    handleStatusChange(newStatus);
  };

  const handleStatusChange = (newStatus: OrderStatus, note?: string) => {
    startTransition(async () => {
      const res = await updateOrderStatus(order.id, newStatus, note);
      if ("error" in res && res.error) {
        toast.error(res.error);
      } else {
        toast.success(`Statut mis à jour : ${ORDER_STATUS_CONFIG[newStatus].label}`);
        setStatusDropdown(false);
        setPendingStatusModal(false);
        router.refresh();
      }
    });
  };

  const handleAssignDriver = (newDriverId: string) => {
    const targetId = newDriverId === "unassigned" ? null : newDriverId;
    startAssignTransition(async () => {
      try {
        const res = await assignOrderDelivery(order.id, targetId);
        if (res.error) {
          toast.error(res.error);
        } else {
          setAssignedDriverId(targetId);
          toast.success(
            targetId ? "Livreur assigné avec succès !" : "Commande désassignée"
          );
          router.refresh();
        }
      } catch (err: any) {
        toast.error(err.message || "Erreur lors de l'assignation");
      }
    });
  };

  const assignedDriver = deliveryAgents?.find((a) => a.userId === assignedDriverId);

  const confirmDeleteOrder = () => {
    startDeleteTransition(async () => {
      try {
        const res = await deleteOrder(order.id);
        if ("error" in res && res.error) {
          toast.error(res.error);
          return;
        }
        toast.success("Commande supprimée avec succès");
        router.push("/orders");
      } catch {
        toast.error("Erreur lors de la suppression de la commande");
      }
    });
  };

  const renderInlineField = ({
    field,
    label,
    value,
    icon,
  }: {
    field: string;
    label: string;
    value: string;
    icon: React.ReactNode;
  }) => (
    <div className="flex items-center justify-between py-3 border-b border-line-soft last:border-0 group">
      <div className="flex-1 min-w-0 pr-3">
        <span className="text-[10px] uppercase tracking-[0.14em] text-ink-4 font-mono block mb-1">
          {label}
        </span>
        {editing === field ? (
          <div className="flex items-center gap-2 mt-1">
            <input
              type="text"
              autoFocus
              value={tempValues[field as keyof typeof tempValues]}
              onChange={(e) =>
                setTempValues((v) => ({ ...v, [field]: e.target.value }))
              }
              className="flex-1 bg-bg-elev-2 border border-ink-3 rounded-lg px-3 py-1.5 text-[13px] text-ink outline-none"
              onKeyDown={(e) => {
                if (e.key === "Enter") saveField(field);
                if (e.key === "Escape") cancelEdit();
              }}
            />
            <button
              onClick={() => saveField(field)}
              disabled={isPending}
              className="p-1.5 rounded-lg bg-green-400/10 text-green-400 hover:bg-green-400/20 transition-colors"
            >
              <Check className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={cancelEdit}
              className="p-1.5 rounded-lg bg-red-400/10 text-red-400 hover:bg-red-400/20 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <p className="text-[13px] text-ink flex items-center gap-1.5 truncate">
            {icon}
            {value || <span className="text-ink-4 italic">Non renseigné</span>}
          </p>
        )}
      </div>
      {editing !== field && (
        <button
          onClick={() => startEdit(field)}
          className="opacity-70 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity p-1.5 rounded-lg hover:bg-bg-elev text-ink-4 hover:text-ink-2"
          title="Modifier ce champ"
        >
          <Pencil className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );

  const cleanPhone = formatWhatsAppPhone(order.customerPhone);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Colonne principale */}
      <div className="lg:col-span-2 flex flex-col gap-6">
        {/* Informations client */}
        <div className="rounded-2xl border border-line bg-bg-elev/30 p-4 sm:p-6">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-sm font-semibold text-ink">Informations client</h2>
          </div>
          <div className="flex flex-col">
            {renderInlineField({
              field: "customerName",
              label: "Nom complet",
              value: order.customerName,
              icon: <User className="w-3.5 h-3.5 text-ink-4" />,
            })}
            {renderInlineField({
              field: "customerPhone",
              label: "Téléphone",
              value: order.customerPhone,
              icon: <Phone className="w-3.5 h-3.5 text-ink-4" />,
            })}
            {renderInlineField({
              field: "quartier",
              label: "Quartier / Zone",
              value: order.quartier ?? "",
              icon: <MapPin className="w-3.5 h-3.5 text-ink-4" />,
            })}
            {renderInlineField({
              field: "notes",
              label: "Note de suivi / closer",
              value: order.notes ?? "",
              icon: <FileText className="w-3.5 h-3.5 text-amber-400" />,
            })}
          </div>

          {/* Quick Call & WhatsApp Action Bar */}
          <div className="flex flex-wrap items-center gap-2 pt-4 mt-2 border-t border-line-soft">
            <a
              href={`tel:${order.customerPhone}`}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold bg-blue-500/10 text-blue-400 border border-blue-500/25 hover:bg-blue-500/20 active:scale-95 transition-all"
            >
              <Phone className="w-3.5 h-3.5" />
              <span>Appeler le client</span>
            </a>
            {cleanPhone && (
              <a
                href={`https://wa.me/${cleanPhone}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/25 hover:bg-emerald-500/20 active:scale-95 transition-all"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Ouvrir dans WhatsApp</span>
              </a>
            )}
          </div>
        </div>

        {/* Articles commandés */}
        <div className="rounded-2xl border border-line bg-bg-elev/30 p-4 sm:p-6">
          <h2 className="text-sm font-medium text-ink mb-4">Articles commandés</h2>
          <div className="flex flex-col gap-3">
            {order.items.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-4 p-3 rounded-xl bg-bg-elev border border-line-soft"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-bg-elev-2 flex items-center justify-center">
                    {item.product.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.product.imageUrl}
                        alt={item.product.name}
                        className="w-full h-full object-cover rounded-lg"
                      />
                    ) : (
                      <Package className="w-4 h-4 text-ink-4" />
                    )}
                  </div>
                  <div>
                    <p className="text-[13px] font-medium text-ink">{item.product.name}</p>
                    {item.packName ? (
                      <p className="text-[11px] text-emerald-400 font-medium">
                        Pack : {item.packName} ({item.unitsCount} {item.unitsCount > 1 ? "unités" : "unité"})
                      </p>
                    ) : (
                      <p className="text-[11px] text-ink-4">
                        {item.quantity} × {formatXOF(item.unitPrice || item.price)}
                      </p>
                    )}
                  </div>
                </div>
                <div className="text-right">
                  <p className="font-mono text-ink font-medium text-[13px]">
                    {formatXOF(item.totalPrice || item.price)}
                  </p>
                  {item.packName && (
                    <span className="text-[10px] text-ink-4">
                      {item.quantity} {item.quantity > 1 ? "packs" : "pack"}
                    </span>
                  )}
                </div>
              </div>
            ))}

            {/* Total */}
            <div className="flex items-center justify-between pt-3 border-t border-line mt-1">
              <p className="text-sm font-medium text-ink-3">Total</p>
              <p className="font-mono text-lg font-semibold text-ink">
                {formatXOF(order.totalAmount)}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Colonne secondaire */}
      <div className="flex flex-col gap-4">
        {/* Statut COD */}
        <div className="rounded-2xl border border-line bg-bg-elev/30 p-5">
          <p className="text-[10px] uppercase tracking-[0.12em] text-ink-4 font-mono mb-3">Statut de la commande</p>

          <div className="relative">
            <button
              onClick={() => setStatusDropdown(!statusDropdown)}
              disabled={isPending}
              className="w-full flex items-center justify-between gap-2 p-3 rounded-xl bg-bg-elev border border-line hover:bg-bg-elev-2 transition-colors"
            >
              <StatusBadge status={order.status} />
              <ChevronDown className={cn("w-4 h-4 text-ink-3 transition-transform", statusDropdown && "rotate-180")} />
            </button>

            {statusDropdown && (
              <div className="absolute top-full left-0 right-0 mt-1 z-20 rounded-xl border border-line bg-[#111] shadow-xl overflow-hidden">
                {STATUS_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => handleStatusSelect(opt.value as OrderStatus)}
                    className={cn(
                      "w-full text-left px-3 py-2.5 text-[13px] transition-colors hover:bg-bg-elev",
                      order.status === opt.value ? "bg-bg-elev-2 text-ink" : "text-ink-2"
                    )}
                  >
                    <StatusBadge status={opt.value as OrderStatus} />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Livreur COD Assigné Card */}
        <div className="rounded-2xl border border-line bg-bg-elev/30 p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Truck className="w-4 h-4 text-emerald-400" />
              <p className="text-[10px] uppercase tracking-[0.12em] text-ink-4 font-mono">
                Livreur COD Assigné
              </p>
            </div>
            {assignedDriver && (
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/25">
                Assigné
              </span>
            )}
          </div>

          {currentUserRole !== "DELIVERY" ? (
            <div className="space-y-2.5">
              <div className="relative">
                <select
                  value={assignedDriverId || "unassigned"}
                  disabled={isAssigning}
                  onChange={(e) => handleAssignDriver(e.target.value)}
                  className={cn(
                    "w-full appearance-none rounded-xl border border-line bg-bg-elev py-2.5 pl-3 pr-8 text-xs text-ink focus:border-ink-3 focus:outline-none cursor-pointer transition-colors",
                    isAssigning && "opacity-60 cursor-not-allowed"
                  )}
                >
                  <option value="unassigned" className="bg-[#121214] text-ink-4">
                    -- Non assigné (Aucun livreur) --
                  </option>
                  {deliveryAgents?.map((agent) => (
                    <option
                      key={agent.id}
                      value={agent.userId}
                      className="bg-[#121214] text-ink"
                    >
                      {agent.user.name || agent.user.email} (
                      {agent.role === "DELIVERY" ? "Livreur" : "Staff"}
                      {agent.user.phone ? ` • ${agent.user.phone}` : ""})
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-4" />
              </div>

              {assignedDriver && (
                <div className="rounded-xl border border-line-soft bg-bg-elev/60 p-3 flex flex-col gap-2 mt-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-xs text-ink">
                      {assignedDriver.user.name || assignedDriver.user.email}
                    </span>
                    <span className="text-[10px] text-ink-4 font-mono">
                      {assignedDriver.role === "DELIVERY" ? "Livreur" : "Staff"}
                    </span>
                  </div>

                  {assignedDriver.user.phone && (
                    <div className="flex items-center justify-between pt-1 border-t border-line-soft">
                      <span className="text-[11px] font-mono text-ink-3">
                        {assignedDriver.user.phone}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <a
                          href={`https://wa.me/${formatWhatsAppPhone(assignedDriver.user.phone)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1 rounded-md text-emerald-400 hover:bg-emerald-500/15 transition-colors"
                          title="WhatsApp"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                        </a>
                        <a
                          href={`tel:${assignedDriver.user.phone}`}
                          className="p-1 rounded-md text-blue-400 hover:bg-blue-500/15 transition-colors"
                          title="Appeler"
                        >
                          <Phone className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3 flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/15 flex items-center justify-center text-emerald-400 shrink-0">
                <Truck className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-semibold text-ink">Votre mission de livraison</p>
                <p className="text-[11px] text-ink-4 mt-0.5">
                  Cette commande vous est directement assignée pour livraison.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Metadata */}
        <div className="rounded-2xl border border-line bg-bg-elev/30 p-5 flex flex-col gap-3">
          <p className="text-[10px] uppercase tracking-[0.12em] text-ink-4 font-mono">Détails</p>
          <div className="flex flex-col gap-2">
            <div className="flex justify-between text-[12px]">
              <span className="text-ink-3">Créée le</span>
              <span className="text-ink">{formatDate(order.createdAt)}</span>
            </div>
            <div className="flex justify-between text-[12px]">
              <span className="text-ink-3">Mise à jour</span>
              <span className="text-ink">{formatDate(order.updatedAt)}</span>
            </div>
            <div className="flex justify-between text-[12px]">
              <span className="text-ink-3">Référence</span>
              <span className="text-ink font-mono text-[10px] bg-bg-elev px-1.5 py-0.5 rounded">
                #{order.id.slice(-8).toUpperCase()}
              </span>
            </div>
          </div>
        </div>

        {/* Danger zone (Admins / Staff only) */}
        {currentUserRole !== "DELIVERY" && (
          <Button
            variant="danger"
            onClick={() => setShowDeleteModal(true)}
            icon={<Trash2 className="w-3.5 h-3.5" />}
            className="w-full justify-center cursor-pointer"
          >
            Supprimer la commande
          </Button>
        )}
      </div>

      {/* Confirmation Modal for Order Deletion */}
      <ConfirmModal
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        onConfirm={confirmDeleteOrder}
        title="Supprimer définitivement cette commande ?"
        description={`Êtes-vous sûr de vouloir supprimer définitivement la commande #${order.id.slice(-8).toUpperCase()} (${order.customerName}) ? Cette action est irréversible.`}
        confirmText="Supprimer définitivement"
        cancelText="Conserver la commande"
        variant="danger"
        isLoading={isDeleting}
      />

      {/* Modale de note obligatoire pour le statut "En attente de confirmation" */}
      {pendingStatusModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="w-full max-w-md bg-[#161616] border border-line rounded-2xl p-5 sm:p-6 shadow-2xl flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-yellow-400/10 border border-yellow-400/20 flex items-center justify-center text-yellow-400 shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-ink">
                  Mise en attente de confirmation
                </h3>
                <p className="text-xs text-ink-3">
                  Une note explicative est obligatoire pour ce statut
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-ink-2">
                Motif de la mise en attente <span className="text-yellow-400">*</span>
              </label>
              <textarea
                autoFocus
                rows={3}
                value={pendingNote}
                onChange={(e) => {
                  setPendingNote(e.target.value);
                  if (e.target.value.trim()) setNoteError("");
                }}
                placeholder="Ex: Le client est en réunion, rappeler ce soir vers 18h..."
                className="w-full bg-bg-elev-2 border border-line focus:border-yellow-400/60 focus:ring-1 focus:ring-yellow-400/30 rounded-xl p-3 text-sm text-ink outline-none resize-none placeholder:text-ink-4 transition-all"
              />
              {noteError && (
                <span className="text-xs text-red-400 font-medium">{noteError}</span>
              )}
            </div>

            {/* Suggestions rapides en 1 clic */}
            <div className="flex flex-col gap-1">
              <span className="text-[10px] text-ink-4 font-mono uppercase tracking-wider">
                Suggestions rapides :
              </span>
              <div className="flex flex-wrap gap-1.5">
                {[
                  "Rappeler plus tard aujourd'hui",
                  "Demande à être rappelé ce soir",
                  "Doit vérifier sa disponibilité",
                  "En déplacement, à relancer demain",
                  "Sonnerie sans réponse",
                ].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setPendingNote(preset);
                      setNoteError("");
                    }}
                    className="text-[11px] px-2.5 py-1 rounded-lg bg-bg-elev hover:bg-bg-elev-2 border border-line text-ink-3 hover:text-ink transition-colors cursor-pointer text-left"
                  >
                    + {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-line mt-1">
              <button
                type="button"
                disabled={isPending}
                onClick={() => setPendingStatusModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-medium text-ink-3 hover:text-ink hover:bg-bg-elev transition-colors cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={isPending || !pendingNote.trim()}
                onClick={() => {
                  if (!pendingNote.trim()) {
                    setNoteError("Veuillez renseigner un motif pour mettre en attente.");
                    return;
                  }
                  handleStatusChange("PENDING_CONFIRMATION", pendingNote.trim());
                }}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-yellow-400 hover:bg-yellow-300 text-black transition-all shadow-md disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer flex items-center gap-1.5"
              >
                {isPending ? "Enregistrement..." : "Confirmer la mise en attente"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
