import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Attachment } from './studio';

export type SessionAttachment = Attachment & { type: string };
type AttachmentSession = {
  attachments: SessionAttachment[];
  setAttachments: (files: SessionAttachment[]) => void;
  sentPreviews: Record<string, string>;
  rememberSent: (files: SessionAttachment[]) => void;
  createPreview: (file: File) => string;
  revokePreview: (url: string) => void;
};
const AttachmentContext = createContext<AttachmentSession | null>(null);

// Blob URLs live for the app session, so navigating between workspaces does not discard a draft.
// File contents never enter localStorage or cross-tab synchronization.
export function AttachmentSessionProvider({ children }: { children: ReactNode }) {
  const [attachments, setAttachments] = useState<SessionAttachment[]>([]);
  const [sentPreviews, setSentPreviews] = useState<Record<string, string>>({});
  const objectUrls = useRef(new Set<string>());
  useEffect(() => {
    const urls = objectUrls.current;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);
  const createPreview = (file: File) => {
    const url = URL.createObjectURL(file);
    objectUrls.current.add(url);
    return url;
  };
  const revokePreview = (url: string) => {
    URL.revokeObjectURL(url);
    objectUrls.current.delete(url);
  };
  const rememberSent = (files: SessionAttachment[]) => {
    setSentPreviews((previous) => ({
      ...previous,
      ...Object.fromEntries(files.filter((file) => file.url).map((file) => [file.id, file.url!])),
    }));
  };
  return (
    <AttachmentContext.Provider
      value={{
        attachments,
        setAttachments,
        sentPreviews,
        rememberSent,
        createPreview,
        revokePreview,
      }}
    >
      {children}
    </AttachmentContext.Provider>
  );
}

export function useAttachmentSession() {
  const context = useContext(AttachmentContext);
  if (!context) throw new Error('AttachmentSessionProvider is required');
  return context;
}
