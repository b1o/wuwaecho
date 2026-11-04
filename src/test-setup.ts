// jsdom has no layout, and so no scrolling. A spec that checks a scroll replaces this no-op.
Element.prototype.scrollIntoView ??= () => {};
