"use client";

import { formatDateTimeWib } from "@preloved/shared";
import { ImagePlus, Send } from "lucide-react";
import { type ChangeEvent, type FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { ReportButton } from "@/components/moderation/report-button";
import { useEventStreamContext, useStreamEvent } from "@/components/realtime/event-stream";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { ChatMessage, ConversationDetail } from "@/lib/api/chat-types";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { isConversationEvent, MAX_CHAT_IMAGES, mergeMessages } from "@/lib/chat-messages";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";
import { useImageSelection } from "@/lib/hooks/use-image-selection";
import { IMAGE_ACCEPT, progressFetch } from "@/lib/upload";
import { cn } from "@/lib/utils";
import { BatchProgress, SelectedImages, UploadIssues } from "../upload/upload-ui";
import { OfferCard, OfferComposer } from "./offer-card";

export function ChatThread({
  initialDetail,
  initialMessages,
  initialCursor,
  viewerId,
  openOffer,
}: {
  initialDetail: ConversationDetail;
  initialMessages: ChatMessage[];
  initialCursor: string | null;
  viewerId: string;
  openOffer: boolean;
}) {
  const conversationId = initialDetail.id;
  const { refreshCounts } = useEventStreamContext();
  const [detail, setDetail] = useState(initialDetail);
  const [messages, setMessages] = useState(() => mergeMessages([], initialMessages));
  const [cursor, setCursor] = useState(initialCursor);
  const [counterpartReadAt, setCounterpartReadAt] = useState(initialDetail.counterpart_last_read_at);
  const [text, setText] = useState("");
  const [showOfferForm, setShowOfferForm] = useState(openOffer);
  const bottom = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const markRead = useCallback(async () => {
    try {
      await api.conversations[":id"].read.$post({ param: { id: conversationId } });
      refreshCounts();
    } catch {
      return;
    }
  }, [conversationId, refreshCounts]);

  const reloadDetail = useCallback(async () => {
    try {
      const body = await unwrap(api.conversations[":id"].$get({ param: { id: conversationId } }));
      setDetail(body.data);
      setCounterpartReadAt(body.data.counterpart_last_read_at);
    } catch {
      return;
    }
  }, [conversationId]);

  const reloadLatest = useCallback(async () => {
    try {
      const body = await unwrap(
        api.conversations[":id"].messages.$get({ param: { id: conversationId }, query: { limit: "30" } }),
      );
      setMessages((current) => mergeMessages(current, body.data));
    } catch {
      return;
    }
  }, [conversationId]);

  useEffect(() => {
    void markRead();
  }, [markRead]);

  const lastId = messages.at(-1)?.id;
  useEffect(() => {
    if (lastId) bottom.current?.scrollIntoView({ block: "end" });
  }, [lastId]);

  useStreamEvent("message.created", (data) => {
    if (!isConversationEvent(data, conversationId)) return;
    const message = (data as { message: ChatMessage }).message;
    setMessages((current) => mergeMessages(current, [message]));
    if (message.sender_id !== viewerId && document.visibilityState === "visible") void markRead();
    if (message.type !== "text") void reloadDetail();
  });
  useStreamEvent("offer.updated", (data) => {
    if (!isConversationEvent(data, conversationId)) return;
    const offer = (data as { offer: NonNullable<ChatMessage["offer"]> }).offer;
    setMessages((current) =>
      current.map((message) => (message.offer?.id === offer.id ? { ...message, offer } : message)),
    );
    void reloadDetail();
  });
  useStreamEvent("message.read", (data) => {
    if (!isConversationEvent(data, conversationId)) return;
    setCounterpartReadAt((data as { read_at: string }).read_at);
  });
  useStreamEvent("ready", (data) => {
    if ((data as { resync?: boolean } | null)?.resync) {
      void reloadLatest();
      void reloadDetail();
    }
  });

  const send = useAction(async (body: string) =>
    unwrap(api.conversations[":id"].messages.$post({ param: { id: conversationId }, json: { body } })),
  );
  const photos = useImageSelection(MAX_CHAT_IMAGES);
  const [uploadPercent, setUploadPercent] = useState<number | null>(null);
  const upload = useAction(async (files: File[]) =>
    unwrap(
      api.conversations[":id"].messages.images.$post(
        { param: { id: conversationId }, form: { file: files } },
        { fetch: progressFetch(setUploadPercent) },
      ),
    ),
  );
  const older = useAction(async (value: string) =>
    unwrap(
      api.conversations[":id"].messages.$get({
        param: { id: conversationId },
        query: { limit: "30", cursor: value },
      }),
    ),
  );

  async function onSend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = text.trim();
    if (!body) return;
    const result = await send.run(body);
    if (result) {
      setText("");
      setMessages((current) => mergeMessages(current, [result.data]));
    }
  }

  async function onFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = [...(event.target.files ?? [])];
    event.target.value = "";
    await photos.add(files);
  }

  async function sendPhotos() {
    if (photos.items.length === 0) return;
    setUploadPercent(0);
    const result = await upload.run(photos.items.map((item) => item.file));
    setUploadPercent(null);
    if (result) {
      photos.clear();
      setMessages((current) => mergeMessages(current, [result.data]));
    }
  }

  async function loadOlder() {
    if (!cursor) return;
    const result = await older.run(cursor);
    if (result) {
      setMessages((current) => mergeMessages(current, result.data));
      setCursor(result.meta.next_cursor);
    }
  }

  const onOfferChanged = () => {
    setShowOfferForm(false);
    void reloadDetail();
    void reloadLatest();
  };

  const lastOwn = [...messages].reverse().find((message) => message.sender_id === viewerId);
  const lastOwnRead =
    lastOwn && counterpartReadAt ? Date.parse(counterpartReadAt) >= Date.parse(lastOwn.created_at) : false;
  const rules = detail.offer_rules;
  const error = send.error ?? upload.error;

  return (
    <div className="flex flex-col gap-3">
      <Alert variant="warning">{copy.inbox.antiBypass}</Alert>
      {detail.active_offer?.status === "accepted" ? (
        <OfferCard
          offer={detail.active_offer}
          minAmount={rules.min_amount}
          maxAmount={rules.max_amount}
          onChanged={onOfferChanged}
          checkoutHref={
            detail.role === "buying" && detail.product.status === "active"
              ? `/checkout?product=${detail.product.id}&offer=${detail.active_offer.id}`
              : null
          }
        />
      ) : null}
      <div
        className="flex min-h-[40vh] flex-col gap-2 rounded-lg border border-border p-3"
        aria-live="polite"
      >
        {cursor ? (
          <Button
            variant="ghost"
            size="sm"
            className="self-center"
            disabled={older.pending}
            onClick={loadOlder}
          >
            {copy.inbox.loadOlder}
          </Button>
        ) : null}
        {messages.map((message) => {
          const own = message.sender_id === viewerId;
          if (message.type === "system") {
            return (
              <p
                key={message.id}
                className="mx-auto max-w-md rounded-md bg-muted px-3 py-1.5 text-center text-xs"
              >
                <span className="sr-only">{copy.inbox.systemLabel}: </span>
                {message.body}
              </p>
            );
          }
          return (
            <div
              key={message.id}
              className={cn("group flex flex-col gap-1", own ? "items-end" : "items-start")}
            >
              {message.type === "offer" && message.offer ? (
                <OfferCard
                  offer={message.offer}
                  minAmount={rules.min_amount}
                  maxAmount={rules.max_amount}
                  onChanged={onOfferChanged}
                />
              ) : null}
              {message.type === "text" ? (
                <p
                  className={cn(
                    "max-w-[80%] whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-sm",
                    own ? "bg-primary text-primary-foreground" : "bg-muted",
                  )}
                >
                  {message.body}
                </p>
              ) : null}
              {message.type === "image" ? (
                <div className="grid max-w-[80%] grid-cols-2 gap-1">
                  {message.attachments.map((attachment, index) => (
                    <a key={attachment.media_id} href={attachment.large_url} target="_blank" rel="noreferrer">
                      <img
                        src={attachment.thumb_url}
                        alt={copy.inbox.photoAlt(index + 1)}
                        width={attachment.width}
                        height={attachment.height}
                        loading="lazy"
                        className="h-32 w-full rounded-md object-cover"
                      />
                    </a>
                  ))}
                </div>
              ) : null}
              <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                <time dateTime={message.created_at}>{formatDateTimeWib(message.created_at)}</time>
                {own && message.id === lastOwn?.id && lastOwnRead ? <span>{copy.inbox.read}</span> : null}
                {!own ? (
                  <ReportButton
                    targetType="message"
                    targetId={message.id}
                    compact
                    className="opacity-0 focus:opacity-100 group-hover:opacity-100"
                  />
                ) : null}
              </div>
            </div>
          );
        })}
        <div ref={bottom} />
      </div>
      {detail.closed_reason ? (
        <Alert variant="info">{copy.inbox.closed[detail.closed_reason]}</Alert>
      ) : (
        <>
          {error ? <Alert variant="error">{error}</Alert> : null}
          {rules.can_offer && showOfferForm ? (
            <OfferComposer
              productId={detail.product.id}
              minAmount={rules.min_amount}
              maxAmount={rules.max_amount}
              onCreated={onOfferChanged}
              autoFocus={openOffer}
            />
          ) : null}
          <UploadIssues issues={photos.issues} />
          {photos.items.length > 0 || photos.preparing ? (
            <div className="flex flex-col gap-3 rounded-lg border border-border p-3">
              <SelectedImages items={photos.items} onRemove={photos.remove} disabled={upload.pending} />
              {photos.preparing ? (
                <p role="status" className="text-sm text-muted-foreground">
                  {copy.upload.preparing}
                </p>
              ) : null}
              <BatchProgress percent={uploadPercent} label={copy.inbox.sendPhotos} />
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={upload.pending || photos.preparing || photos.items.length === 0}
                  onClick={sendPhotos}
                >
                  <Send aria-hidden="true" className="size-4" />
                  {copy.inbox.sendPhotos}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={upload.pending}
                  onClick={photos.clear}
                >
                  {copy.common.cancel}
                </Button>
                <span className="text-xs text-muted-foreground">
                  {copy.upload.selected(photos.items.length, MAX_CHAT_IMAGES)}
                </span>
              </div>
            </div>
          ) : null}
          <form onSubmit={onSend} className="flex items-end gap-2">
            <input
              ref={fileInput}
              type="file"
              accept={IMAGE_ACCEPT}
              multiple
              className="sr-only"
              aria-label={copy.inbox.attach}
              onChange={onFiles}
              tabIndex={-1}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label={copy.inbox.attach}
              title={copy.inbox.attachHint(MAX_CHAT_IMAGES)}
              disabled={upload.pending || photos.preparing || photos.items.length >= MAX_CHAT_IMAGES}
              onClick={() => fileInput.current?.click()}
              className="h-10"
            >
              <ImagePlus aria-hidden="true" className="size-4" />
            </Button>
            {rules.can_offer && !showOfferForm ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-10"
                onClick={() => setShowOfferForm(true)}
              >
                {copy.inbox.makeOffer}
              </Button>
            ) : null}
            <label htmlFor="chat-message" className="sr-only">
              {copy.inbox.placeholder}
            </label>
            <textarea
              id="chat-message"
              value={text}
              rows={1}
              maxLength={2000}
              placeholder={copy.inbox.placeholder}
              onChange={(event) => setText(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
              className="min-h-10 flex-1 resize-none rounded-md border border-border bg-background px-3 py-2 text-sm"
            />
            <Button
              type="submit"
              className="h-10"
              disabled={send.pending || !text.trim()}
              aria-label={copy.inbox.send}
            >
              <Send aria-hidden="true" className="size-4" />
            </Button>
          </form>
          {upload.pending ? <p className="text-xs text-muted-foreground">{copy.inbox.sending}</p> : null}
        </>
      )}
    </div>
  );
}
