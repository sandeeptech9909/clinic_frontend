"use client";

import { ApiError } from "@/api/client";
import { labOrderLink, labOverviewQuery, type DentalClient } from "@/api/dental-lab/dental-lab.api";
import { LocalQr } from "@/components/local-qr";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Download, MessageCircle, RefreshCw, ShieldAlert } from "lucide-react";
import { useState } from "react";

/**
 * The QR code (and link) a clinic scans to send this lab an order, with no login and no payment.
 * The clinic confirms itself with its saved mobile number; the order waits for the lab to accept it.
 */
export function OrderQrModal({ client, owner, onClose }: { client: DentalClient; owner: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const link = useQuery({ queryKey: ["dental-lab", "order-link", client.id], queryFn: () => labOrderLink(client.id) });
  const overview = useQuery(labOverviewQuery);
  const whatsappLive = overview.data?.lab.whatsappLive ?? false;
  const [note, setNote] = useState("");
  const renew = useMutation({
    mutationFn: () => labOrderLink(client.id, true),
    onSuccess: (next) => {
      queryClient.setQueryData(["dental-lab", "order-link", client.id], next);
      setNote("New QR made. The old QR and link no longer work.");
    },
    onError: (reason) => setNote(reason instanceof ApiError ? reason.message : "Could not make a new QR."),
  });
  const url = link.data?.url ?? "";
  const download = async () => {
    const { default: qr } = await import("qrcode");
    const anchor = document.createElement("a");
    anchor.href = await qr.toDataURL(url, { width: 1024, margin: 2 });
    anchor.download = `order-qr-${client.name.replace(/[^\w]+/g, "-").toLowerCase()}.png`;
    anchor.click();
  };
  const phone = client.phone?.replace(/\D/g, "") ?? "";
  const shareText = `Send your lab orders to ${link.data?.labName ?? "our lab"} from this link (no login, no payment): ${url}`;

  return (
    <Modal open title={`Order QR · ${client.name}`} description="The clinic scans this to send you an order. You check and accept each order before work starts. No payment is taken." onClose={onClose}>
      {link.isError ? (
        <p className="text-sm text-destructive">{link.error instanceof ApiError ? link.error.message : "Could not load the QR."}</p>
      ) : !link.data ? (
        <Skeleton className="mx-auto size-56 rounded-2xl" />
      ) : (
        <div className="flex flex-col items-center gap-4">
          <div className="rounded-2xl border border-border bg-white p-3">
            <LocalQr value={url} alt={`Order QR for ${client.name}`} size={220} />
          </div>
          <p className="w-full break-all rounded-xl bg-muted/50 px-3 py-2 text-center text-xs text-muted-foreground">{url}</p>
          {!link.data.needsPhone ? (
            <p className="flex w-full items-start gap-2 rounded-xl bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
              <ShieldAlert className="mt-0.5 size-3.5 shrink-0" />
              This clinic has no mobile number saved, so anyone with the QR can send an order. Add its mobile (Edit clinic) to make the clinic confirm it.
            </p>
          ) : null}
          <div className="flex flex-wrap justify-center gap-2">
            <Button variant="outline" onClick={() => void download()}>
              <Download className="size-4" /> Download QR
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                void navigator.clipboard.writeText(url).then(() => setNote("Link copied."));
              }}
            >
              <Copy className="size-4" /> Copy link
            </Button>
            <a
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-border px-4 text-sm font-medium hover:bg-accent"
              href={`https://wa.me/${phone.length === 10 ? `91${phone}` : phone}?text=${encodeURIComponent(shareText)}`}
              target="_blank"
              rel="noreferrer"
            >
              <MessageCircle className="size-4" /> Send on WhatsApp
            </a>
            {owner ? (
              <Button
                variant="ghost"
                disabled={renew.isPending}
                onClick={() => {
                  if (window.confirm("Make a new QR? The old QR and link stop working at once.")) renew.mutate();
                }}
              >
                <RefreshCw className="size-4" /> New QR
              </Button>
            ) : null}
          </div>
          <p className={`flex w-full items-start gap-2 rounded-xl px-3 py-2 text-xs ${whatsappLive ? "bg-success/10 text-success" : "bg-muted/60 text-muted-foreground"}`}>
            <MessageCircle className="mt-0.5 size-3.5 shrink-0" />
            {whatsappLive
              ? `WhatsApp orders are on. ${client.name} can message your WhatsApp number from ${client.phone ? "its saved mobile" : "a saved mobile"} and tap New order or My orders.`
              : "WhatsApp orders are off: they start once your own WhatsApp number is connected (Settings → WhatsApp). The QR works without it."}
          </p>
          {note ? (
            <p className="text-xs text-muted-foreground" role="status">
              {note}
            </p>
          ) : null}
        </div>
      )}
    </Modal>
  );
}
