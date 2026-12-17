import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { env } from "./env";

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
}

export interface EmailSender {
  send(message: EmailMessage): Promise<void>;
}

/**
 * Development-only sender: prints the message to the server console.
 * env() refuses EMAIL_TRANSPORT=console in production. A real provider is added
 * once one is chosen and its data-processing terms are reviewed.
 */
class ConsoleEmailSender implements EmailSender {
  async send(message: EmailMessage): Promise<void> {
    console.info(`[dev email] to=${message.to} subject="${message.subject}"\n${message.text}`);
  }
}

/** End-to-end test sender: writes each message as JSON to EMAIL_OUTBOX_DIR. Refused in production. */
class FileEmailSender implements EmailSender {
  constructor(private readonly dir: string) {}
  async send(message: EmailMessage): Promise<void> {
    await mkdir(this.dir, { recursive: true });
    await writeFile(path.join(this.dir, `${Date.now()}-${randomUUID()}.json`), JSON.stringify(message));
  }
}

/**
 * Private test site only (APP_STAGE=staging): writes the message to the server log, where only
 * people with access to the hosting account (Vercel → Logs) can read it. Nothing is sent. The log
 * line holds the recipient's email and a live sign-in link, so this must never run for real users.
 */
class LogEmailSender implements EmailSender {
  async send(message: EmailMessage): Promise<void> {
    console.info(`[test-site email, not sent] to=${message.to} subject="${message.subject}"\n${message.text}`);
  }
}

let override: EmailSender | undefined;

/** Tests can capture outgoing email. */
export function setEmailSenderForTests(sender: EmailSender | undefined) {
  override = sender;
}

export function emailSender(): EmailSender {
  if (override) return override;
  switch (env().EMAIL_TRANSPORT) {
    case "console":
      return new ConsoleEmailSender();
    case "file": {
      const dir = env().EMAIL_OUTBOX_DIR;
      if (!dir) throw new Error("EMAIL_OUTBOX_DIR is required for EMAIL_TRANSPORT=file");
      return new FileEmailSender(dir);
    }
    case "log":
      return new LogEmailSender();
  }
}
