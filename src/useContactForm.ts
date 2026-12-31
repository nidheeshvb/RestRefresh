import { useCallback, useState } from 'react';

interface ContactFormState {
  submitting: boolean;
  succeeded: boolean;
  failed: boolean;
}

/** Sends the contact form to /api/contact. submit() throws if sending fails. */
export function useContactForm() {
  const [state, setState] = useState<ContactFormState>({ submitting: false, succeeded: false, failed: false });

  const submit = useCallback(async (data: Record<string, string>) => {
    setState({ submitting: true, succeeded: false, failed: false });
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok || !result.ok) throw new Error(result.error || 'Could not send your message');
      setState({ submitting: false, succeeded: true, failed: false });
    } catch (error) {
      setState({ submitting: false, succeeded: false, failed: true });
      throw error;
    }
  }, []);

  return [state, submit] as const;
}
