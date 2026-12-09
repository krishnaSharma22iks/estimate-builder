import { useEffect, useLayoutEffect, useRef, useState } from "react";
import mimiIcon from "../assets/mimiicon.jpeg";
import { useAuth } from "../contexts/useAuth";
import { sendMimiMessage } from "../services/mimi.js";
import {
  MIMI_PREFERENCE_CHANGE_EVENT,
  readMimiEnabledPreference,
} from "../utils/mimiPreference.js";
import "./MimiAssistant.css";

const WELCOME_MESSAGE = {
  role: "assistant",
  text: "Hi, I’m Mimi! Ask me how to use Estimate Builder. I can guide you, but I can’t view or change your records.",
  localOnly: true,
};

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

const getSafeInsets = (element) => {
  const styles = window.getComputedStyle(element);
  const readInset = (name) => Number.parseFloat(styles.getPropertyValue(name)) || 0;
  return {
    top: readInset("--mimi-safe-top"),
    right: readInset("--mimi-safe-right"),
    bottom: readInset("--mimi-safe-bottom"),
    left: readInset("--mimi-safe-left"),
  };
};

export default function MimiAssistant() {
  const { user } = useAuth();
  const [isEnabled, setIsEnabled] = useState(() =>
    readMimiEnabledPreference(user?.id)
  );
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([WELCOME_MESSAGE]);
  const [draft, setDraft] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [buttonPosition, setButtonPosition] = useState(null);
  const [chatPosition, setChatPosition] = useState(null);
  const toggleRef = useRef(null);
  const chatRef = useRef(null);
  const dragRef = useRef(null);
  const suppressToggleClickRef = useRef(false);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const chatSessionRef = useRef(0);

  useEffect(() => {
    const syncPreference = () => {
      const enabled = readMimiEnabledPreference(user?.id);
      setIsEnabled(enabled);
      if (!enabled) setIsOpen(false);
    };
    syncPreference();
    window.addEventListener(MIMI_PREFERENCE_CHANGE_EVENT, syncPreference);
    return () =>
      window.removeEventListener(MIMI_PREFERENCE_CHANGE_EVENT, syncPreference);
  }, [user?.id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  useEffect(() => {
    if (isOpen) inputRef.current?.focus();
  }, [isOpen]);

  useEffect(() => {
    const constrainPosition = () => {
      const button = toggleRef.current;
      if (!button) return;
      const insets = getSafeInsets(button);
      setButtonPosition((current) => {
        if (!current) return current;
        const minLeft = insets.left + 8;
        const minTop = insets.top + 8;
        return {
          left: clamp(
            current.left,
            minLeft,
            Math.max(minLeft, window.innerWidth - insets.right - button.offsetWidth - 8)
          ),
          top: clamp(
            current.top,
            minTop,
            Math.max(minTop, window.innerHeight - insets.bottom - button.offsetHeight - 8)
          ),
        };
      });
    };
    window.addEventListener("resize", constrainPosition);
    return () => window.removeEventListener("resize", constrainPosition);
  }, []);

  useLayoutEffect(() => {
    if (!isOpen) {
      setChatPosition(null);
      return undefined;
    }

    const positionChat = () => {
      const button = toggleRef.current;
      const chat = chatRef.current;
      if (!button || !chat) return;

      const buttonRect = button.getBoundingClientRect();
      const chatRect = chat.getBoundingClientRect();
      const insets = getSafeInsets(chat);
      const margin = 12;
      const gap = 12;
      const minLeft = insets.left + margin;
      const maxLeft = Math.max(
        minLeft,
        window.innerWidth - insets.right - chatRect.width - margin
      );
      const left = clamp(buttonRect.right - chatRect.width, minLeft, maxLeft);

      const minTop = insets.top + margin;
      const bottomLimit = window.innerHeight - insets.bottom - margin;
      const availableAbove = Math.max(0, buttonRect.top - gap - minTop);
      const availableBelow = Math.max(0, bottomLimit - buttonRect.bottom - gap);
      const placeAbove =
        availableAbove >= chatRect.height || availableAbove >= availableBelow;
      const availableHeight = placeAbove ? availableAbove : availableBelow;
      const height = Math.min(chatRect.height, availableHeight);
      const preferredTop = placeAbove
        ? buttonRect.top - gap - height
        : buttonRect.bottom + gap;
      const top = clamp(
        preferredTop,
        minTop,
        Math.max(minTop, bottomLimit - height)
      );

      setChatPosition({ left, top, height });
    };

    positionChat();
    window.addEventListener("resize", positionChat);
    return () => window.removeEventListener("resize", positionChat);
  }, [buttonPosition, isOpen]);

  const handlePointerDown = (event) => {
    if (isOpen || !event.isPrimary || event.button !== 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startLeft: rect.left,
      startTop: rect.top,
      didDrag: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const deltaX = event.clientX - drag.startX;
    const deltaY = event.clientY - drag.startY;
    if (!drag.didDrag && Math.hypot(deltaX, deltaY) < 6) return;

    drag.didDrag = true;
    event.preventDefault();
    const button = event.currentTarget;
    const insets = getSafeInsets(button);
    const minLeft = insets.left + 8;
    const minTop = insets.top + 8;
    setButtonPosition({
      left: clamp(
        drag.startLeft + deltaX,
        minLeft,
        Math.max(minLeft, window.innerWidth - insets.right - button.offsetWidth - 8)
      ),
      top: clamp(
        drag.startTop + deltaY,
        minTop,
        Math.max(minTop, window.innerHeight - insets.bottom - button.offsetHeight - 8)
      ),
    });
  };

  const handlePointerUp = (event) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (drag.didDrag) {
      suppressToggleClickRef.current = true;
      window.setTimeout(() => {
        suppressToggleClickRef.current = false;
      }, 0);
    }
  };

  const handlePointerCancel = () => {
    dragRef.current = null;
    suppressToggleClickRef.current = false;
  };

  const handleToggleClick = () => {
    if (suppressToggleClickRef.current) {
      suppressToggleClickRef.current = false;
      return;
    }
    setIsOpen((open) => !open);
  };

  const handleSend = async () => {
    const message = draft.trim();
    if (!message || isLoading) return;

    const conversation = [
      ...messages.filter(
        (item) =>
          !item.localOnly &&
          (item.role === "user" || item.role === "assistant")
      ),
      { role: "user", text: message },
    ].slice(-20);
    const requestSession = chatSessionRef.current;

    setMessages((current) => [...current, { role: "user", text: message }]);
    setDraft("");
    setIsLoading(true);

    try {
      const answer = await sendMimiMessage(conversation);
      if (requestSession === chatSessionRef.current) {
        setMessages((current) => [...current, { role: "assistant", text: answer }]);
      }
    } catch (error) {
      if (requestSession === chatSessionRef.current) {
        setMessages((current) => [
          ...current,
          {
            role: "error",
            text: error.message || "Mimi couldn’t respond. Please try again.",
          },
        ]);
      }
    } finally {
      if (requestSession === chatSessionRef.current) {
        setIsLoading(false);
        inputRef.current?.focus();
      }
    }
  };

  const handleNewChat = () => {
    chatSessionRef.current += 1;
    setMessages([WELCOME_MESSAGE]);
    setDraft("");
    setIsLoading(false);
    inputRef.current?.focus();
  };

  const handleKeyDown = (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      handleSend();
    }
  };

  if (!isEnabled) return null;

  return (
    <div className="mimi-assistant">
      {isOpen && (
        <section
          ref={chatRef}
          className="mimi-chat"
          style={{
            left: chatPosition?.left ?? 0,
            top: chatPosition?.top ?? 0,
            height: chatPosition?.height,
            minHeight: chatPosition?.height,
            visibility: chatPosition ? "visible" : "hidden",
          }}
          role="dialog"
          aria-label="Chat with Mimi"
          aria-modal="false"
        >
          <header className="mimi-chat-header">
            <img className="mimi-avatar" src={mimiIcon} alt="Mimi" />
            <div className="mimi-heading">
              <strong>Mimi</strong>
              <span>Estimate Builder help</span>
            </div>
            <button
              type="button"
              className="mimi-new-chat"
              onClick={handleNewChat}
            >
              New chat
            </button>
            <button
              type="button"
              className="mimi-close"
              aria-label="Minimize Mimi chat"
              onClick={() => setIsOpen(false)}
            >
              ×
            </button>
          </header>

          <div className="mimi-messages" aria-live="polite">
            {messages.map((message, index) => (
              <div
                key={`${message.role}-${index}`}
                className={`mimi-message mimi-message-${message.role}`}
              >
                {message.text}
              </div>
            ))}
            {isLoading && (
              <div className="mimi-message mimi-message-assistant mimi-typing">
                Mimi is thinking…
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          <form
            className="mimi-composer"
            onSubmit={(event) => {
              event.preventDefault();
              handleSend();
            }}
          >
            <textarea
              ref={inputRef}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask Mimi about Estimate Builder…"
              aria-label="Message Mimi"
              maxLength={2000}
              rows={2}
              disabled={isLoading}
            />
            <button
              type="submit"
              className="mimi-send"
              disabled={isLoading || !draft.trim()}
              aria-label="Send message"
            >
              Send
            </button>
          </form>
        </section>
      )}

      <button
        ref={toggleRef}
        type="button"
        className="mimi-toggle"
        style={buttonPosition
          ? {
              left: buttonPosition.left,
              top: buttonPosition.top,
              right: "auto",
              bottom: "auto",
            }
          : undefined}
        aria-label={isOpen ? "Close Mimi chat" : "Open Mimi chat"}
        aria-expanded={isOpen}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onClick={handleToggleClick}
      >
        <img className="mimi-toggle-image" src={mimiIcon} alt="" />
      </button>
    </div>
  );
}
