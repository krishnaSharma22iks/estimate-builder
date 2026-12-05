import { useEffect, useRef, useState } from "react";
import { sendMimiMessage } from "../services/mimi.js";
import "./MimiAssistant.css";

const WELCOME_MESSAGE = {
  role: "assistant",
  text: "Hi, I’m Mimi! Ask me how to use Estimate Builder. I can guide you, but I can’t view or change your records.",
  localOnly: true,
};

export default function MimiAssistant() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([WELCOME_MESSAGE]);
  const [draft, setDraft] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const chatSessionRef = useRef(0);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  useEffect(() => {
    if (isOpen) inputRef.current?.focus();
  }, [isOpen]);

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

  return (
    <div className="mimi-assistant">
      {isOpen && (
        <section
          className="mimi-chat"
          role="dialog"
          aria-label="Chat with Mimi"
          aria-modal="false"
        >
          <header className="mimi-chat-header">
            <div className="mimi-avatar" aria-hidden="true">m</div>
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
              aria-label="Close Mimi chat"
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
        type="button"
        className="mimi-toggle"
        aria-label={isOpen ? "Close Mimi chat" : "Open Mimi chat"}
        aria-expanded={isOpen}
        onClick={() => setIsOpen((open) => !open)}
      >
        <span className="mimi-toggle-face" aria-hidden="true">m</span>
        <span className="mimi-toggle-label">Mimi</span>
      </button>
    </div>
  );
}
