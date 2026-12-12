import { useQuery } from '@tanstack/react-query';
import { AxiosError } from 'axios';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useColorScheme } from '$app/common/colors';
import { endpoint } from '$app/common/helpers';
import { request } from '$app/common/helpers/request';
import { Quote } from '$app/common/interfaces/quote';
import { ProposalPreview as PreviewResponse } from '$app/common/interfaces/quote-proposal';
import { ValidationBag } from '$app/common/interfaces/validation-bag';
import { Button } from '$app/components/forms';
import { chooseProposalOption, proposalDefaults } from '../common/proposal';

export function ProposalPreview({
  quote,
  readOnly = false,
}: {
  quote: Quote;
  readOnly?: boolean;
}) {
  const [t] = useTranslation();
  const colors = useColorScheme();
  const [draft, setDraft] = useState(quote);
  const defaults = () =>
    quote.proposal_offer?.selected_options ?? proposalDefaults(quote);
  const [selected, setSelected] = useState(defaults);
  const [mobile, setMobile] = useState(false);
  const [lastPreview, setLastPreview] = useState<PreviewResponse>();
  const frameRef = useRef<HTMLIFrameElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const [availableWidth, setAvailableWidth] = useState(0);
  const [height, setHeight] = useState(350);
  const viewportWidth = mobile ? 390 : 1024;
  const scale = availableWidth
    ? Math.min(1, availableWidth / viewportWidth)
    : 1;
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const cleanup = useRef<() => void>(() => {});
  const scope = JSON.stringify([
    quote.proposal,
    quote.line_items.map((item) => item.quote_item_id),
  ]);

  useEffect(() => {
    const timer = setTimeout(() => setDraft(quote), 400);
    return () => clearTimeout(timer);
  }, [quote]);
  useEffect(() => setSelected(defaults()), [scope]);
  useEffect(() => () => cleanup.current(), []);
  useEffect(() => {
    const container = viewportRef.current;
    if (!container) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setAvailableWidth(entry.contentRect.width);
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  const preview = useQuery<PreviewResponse, AxiosError<ValidationBag>>({
    queryKey: ['quote-proposal-preview', draft, selected],
    enabled: Boolean(draft.client_id && draft.proposal),
    retry: false,
    queryFn: ({ signal }) =>
      request(
        'POST',
        endpoint('/api/v1/quotes/proposal/preview'),
        {
          ...draft,
          selected_options: selected,
        },
        { signal, skipIntercept: true }
      ).then((response) => response.data.data),
  });

  useEffect(() => {
    if (preview.data) setLastPreview(preview.data);
  }, [preview.data]);
  const shown = preview.data ?? lastPreview;
  const stale = preview.isFetching || Boolean(preview.error) || quote !== draft;
  const disableControls = (frame: HTMLIFrameElement) => {
    frame.contentDocument
      ?.querySelectorAll<HTMLInputElement | HTMLButtonElement>('input,button')
      .forEach((control) => {
        control.disabled = readOnly || stale;
      });
  };
  useEffect(() => {
    if (frameRef.current) disableControls(frameRef.current);
  }, [readOnly, stale, shown]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm">
          {t('proposal_preview_help', {
            defaultValue:
              'Try customer choices without changing or confirming the quote.',
          })}
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            className="rounded border px-3 py-2 text-sm"
            style={{
              backgroundColor: mobile ? colors.$1 : colors.$18,
              color: mobile ? colors.$3 : colors.$1,
              borderColor: colors.$24,
            }}
            aria-pressed={!mobile}
            onClick={() => setMobile(false)}
          >
            {t('desktop')}
          </button>
          <button
            type="button"
            className="rounded border px-3 py-2 text-sm"
            style={{
              backgroundColor: mobile ? colors.$18 : colors.$1,
              color: mobile ? colors.$1 : colors.$3,
              borderColor: colors.$24,
            }}
            aria-pressed={mobile}
            onClick={() => setMobile(true)}
          >
            {t('mobile')}
          </button>
          {!readOnly && (
            <Button
              behavior="button"
              type="secondary"
              onClick={() => setSelected(defaults())}
            >
              {t('reset')}
            </Button>
          )}
        </div>
      </div>
      {!quote.client_id && <p role="status">{t('no_client_selected')}</p>}
      {preview.isFetching && (
        <p role="status">
          {t('updating_total', { defaultValue: 'Updating total…' })}
        </p>
      )}
      {preview.error && (
        <div role="alert" className="text-sm text-red-700">
          <p>
            {preview.error.response?.status === 422
              ? t('proposal_preview_incomplete', {
                  defaultValue:
                    'Finish configuring this section to update the preview.',
                })
              : t('proposal_preview_unavailable', {
                  defaultValue: 'The preview could not be updated. Try again.',
                })}
          </p>
          {shown && (
            <p>
              {t('proposal_preview_previous', {
                defaultValue: 'Showing the last complete version.',
              })}
            </p>
          )}
          <details>
            <summary>{t('details', { defaultValue: 'Details' })}</summary>
            {Object.entries(preview.error.response?.data.errors || {}).map(
              ([field, messages]) => (
                <p key={field}>{messages.join(' ')}</p>
              )
            )}
            {!preview.error.response?.data.errors && (
              <p>{t('an_error_occurred')}</p>
            )}
          </details>
          <Button
            behavior="button"
            type="secondary"
            onClick={() => preview.refetch()}
          >
            {t('retry', { defaultValue: 'Retry' })}
          </Button>
        </div>
      )}
      <div
        ref={viewportRef}
        className="relative w-full overflow-hidden"
        style={{ height: shown ? height * scale : undefined }}
      >
        {shown && (
          <iframe
            ref={frameRef}
            title={t('proposal_customer_preview', {
              defaultValue: 'Customer proposal preview',
            })}
            sandbox="allow-same-origin"
            srcDoc={shown.html}
            className="absolute top-0 block border-0"
            style={{
              width: viewportWidth,
              height,
              left: Math.max(0, (availableWidth - viewportWidth * scale) / 2),
              transform: `scale(${scale})`,
              transformOrigin: 'top left',
            }}
            onLoad={(event) => {
              cleanup.current();
              const frame = event.currentTarget;
              const doc = frame.contentDocument;
              if (!doc) return;
              disableControls(frame);
              const click = (event: Event) => {
                const target = event.target as Element;
                const button = target.closest<HTMLElement>(
                  '[data-proposal-option]'
                );
                if (button?.dataset.proposalOption)
                  setSelected((current) =>
                    chooseProposalOption(
                      draftRef.current,
                      current,
                      button.dataset.proposalOption!
                    )
                  );
              };
              const change = (event: Event) => {
                const input = event.target as HTMLInputElement;
                if (input.dataset.proposalExtra !== undefined) {
                  const index = Number(input.dataset.proposalExtra);
                  setSelected((current) =>
                    input.checked
                      ? [...new Set([...current, index])]
                      : current.filter((value) => value !== index)
                  );
                }
              };
              const content = doc.querySelector('.quote-proposal');
              let resizeFrame = 0;
              const updateHeight = () => {
                cancelAnimationFrame(resizeFrame);
                resizeFrame = requestAnimationFrame(() => {
                  if (!content) return;
                  setHeight(
                    Math.ceil(content.getBoundingClientRect().height + 16)
                  );
                });
              };
              let previousWidth = -1;
              const resize = new ResizeObserver(([entry]) => {
                if (!entry || entry.contentRect.width === previousWidth) return;
                previousWidth = entry.contentRect.width;
                updateHeight();
              });
              resize.observe(frame);
              updateHeight();
              doc.addEventListener('click', click);
              doc.addEventListener('change', change);
              doc.addEventListener('toggle', updateHeight, true);
              cleanup.current = () => {
                resize.disconnect();
                cancelAnimationFrame(resizeFrame);
                doc.removeEventListener('click', click);
                doc.removeEventListener('change', change);
                doc.removeEventListener('toggle', updateHeight, true);
              };
            }}
          />
        )}
      </div>
    </div>
  );
}
