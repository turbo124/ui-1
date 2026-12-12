export interface ProposalOption {
  id: string;
  title: string;
  description: string;
  item_ids: string[];
  features: Record<string, string | number | boolean>;
}

export interface ProposalGroup {
  id: string;
  title: string;
  description: string;
  selection: 'single' | 'multiple';
  required: boolean;
  max_selections: number | null;
  default_option_ids: string[];
  recommended_option_id: string | null;
  presentation: 'comparison' | 'cards' | 'list';
  features: { id: string; label: string }[];
  options: ProposalOption[];
}

export interface QuoteProposal {
  schema_version: 1;
  layout: 'classic' | 'comparison' | 'cards';
  title: string;
  introduction: string;
  groups: ProposalGroup[];
}

export interface ProposalPreview {
  html: string;
  amount: number;
  partial: number;
  total: string;
  deposit: string;
  selected_options: number[];
}

export interface ProposalPricing {
  items: Record<
    string,
    { amount: number; formatted: string; unit_price: string }
  >;
  includes_tax: boolean;
}
