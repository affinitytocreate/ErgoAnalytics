export const PAGE_TYPES = ['home', 'hub', 'product', 'guide', 'tool', 'compare', 'about', 'legal', 'newsletter', 'not_found', 'other'];

export const PLACEMENTS = ['finder', 'card', 'buy_box', 'sticky', 'table', 'guide_inline', 'list_item', 'hero', 'compare', 'quick_pick', 'inline', 'popup', 'unknown'];

// Event name -> the only parameter names that event may send.
export const EVENTS = {
  affiliate_click: ['link_type', 'placement', 'product_id', 'content_id', 'position', 'page_type'],
  outbound_click: ['link_host', 'link_type', 'page_type'],
  internal_click: ['link_type', 'placement', 'content_id', 'page_type'],
  page_not_found: ['link_source', 'page_type'],
};

export const PARAMS = [...new Set(Object.values(EVENTS).flat())];
