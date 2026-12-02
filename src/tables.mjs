export const PAGE_TYPES = ['home', 'hub', 'product', 'guide', 'tool', 'compare', 'about', 'legal', 'newsletter', 'not_found', 'other'];

export const PLACEMENTS = ['finder', 'card', 'buy_box', 'sticky', 'table', 'guide_inline', 'list_item', 'hero', 'compare', 'quick_pick', 'inline', 'popup', 'unknown'];

// Event name -> the only parameter names that event may send.
export const EVENTS = {
  affiliate_click: ['link_type', 'placement', 'product_id', 'content_id', 'position', 'page_type'],
  outbound_click: ['link_host', 'link_type', 'page_type'],
  internal_click: ['link_type', 'placement', 'content_id', 'page_type'],
  page_not_found: ['link_source', 'page_type'],
  read_depth: ['percent', 'content_id', 'page_type'],
  toc_click: ['section_id', 'content_id', 'page_type'],
  filter_use: ['filter_name', 'filter_value', 'page_type'],
  compare_select: ['items_count', 'page_type'],
  compare_view: ['items_count', 'page_type'],
  finder_start: ['page_type'],
  finder_complete: ['results_count', 'excluded_count', 'page_type'],
  finder_result_click: ['position', 'page_type'],
  calculator_start: ['tool_name', 'page_type'],
  calculator_complete: ['tool_name', 'page_type'],
  search_use: ['results_count', 'page_type'],
  newsletter_form_view: ['site', 'placement', 'page_type'],
  newsletter_signup_start: ['site', 'placement', 'page_type'],
  newsletter_signup_submit: ['site', 'placement', 'page_type'],
  newsletter_signup_error: ['site', 'placement', 'error_type', 'page_type'],
  newsletter_confirmed: ['site', 'page_type'],
  newsletter_unsubscribed: ['site', 'page_type'],
};

export const PARAMS = [...new Set(Object.values(EVENTS).flat())];
