import { useQuery } from '@tanstack/react-query';
import { AxiosError } from 'axios';
import { useEffect, useState } from 'react';
import { endpoint } from '$app/common/helpers';
import { request } from '$app/common/helpers/request';
import { Quote } from '$app/common/interfaces/quote';
import { ProposalPricing } from '$app/common/interfaces/quote-proposal';
import { ValidationBag } from '$app/common/interfaces/validation-bag';

export function useProposalPricing(quote: Quote | undefined) {
  const [draft, setDraft] = useState(quote);
  useEffect(() => {
    const timer = setTimeout(() => setDraft(quote), 300);
    return () => clearTimeout(timer);
  }, [quote]);
  return useQuery<ProposalPricing, AxiosError<ValidationBag>>({
    queryKey: [
      'quote-proposal-pricing',
      draft?.id,
      draft?.client_id,
      draft?.proposal_offer?.line_items ?? draft?.line_items,
      draft?.is_amount_discount,
      draft?.uses_inclusive_taxes,
      draft?.tax_rate1,
      draft?.tax_rate2,
      draft?.tax_rate3,
    ],
    enabled: Boolean(draft?.client_id && draft.proposal),
    retry: false,
    queryFn: ({ signal }) =>
      request(
        'POST',
        endpoint('/api/v1/quotes/proposal/pricing'),
        {
          ...draft,
          line_items: draft?.proposal_offer?.line_items ?? draft?.line_items,
        },
        { signal, skipIntercept: true }
      ).then((response) => response.data.data),
  });
}
