import React from 'react';

const renderInline = (text, isLight) => {
  const parts = String(text).split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={i} className={isLight ? 'font-bold text-neutral-950' : 'font-bold text-white'}>
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={i}
          className={`px-1.5 py-0.5 rounded font-mono text-[11px] ${
            isLight ? 'bg-neutral-200 text-amber-800' : 'bg-neutral-800 text-amber-300'
          }`}
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    const linkMatch = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (linkMatch) {
      const [, label, href] = linkMatch;
      const safeHref = href.startsWith('/') || href.startsWith('https://') || href.startsWith('http://') ? href : '#';
      return (
        <a
          key={i}
          href={safeHref}
          className="text-amber-400 hover:text-amber-300 underline font-semibold"
        >
          {label}
        </a>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
};

export const MarkdownMessage = ({ content, isLight = false }) => {
  const lines = String(content || '').split(/\r?\n/);
  const elements = [];
  let listItems = [];

  const flushList = (keyPrefix) => {
    if (listItems.length > 0) {
      elements.push(
        <ul key={`${keyPrefix}-ul`} className="list-disc pl-4 space-y-1 my-1.5">
          {listItems.map((item, idx) => (
            <li key={idx}>{renderInline(item, isLight)}</li>
          ))}
        </ul>
      );
      listItems = [];
    }
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(idx);
      return;
    }

    const bulletMatch = line.match(/^[-*•]\s+(.+)$/) || line.match(/^\d+\.\s+(.+)$/);
    if (bulletMatch) {
      listItems.push(bulletMatch[1]);
      return;
    }

    flushList(idx);

    if (line.startsWith('### ')) {
      elements.push(
        <h4 key={idx} className={`font-bold text-xs mt-2 mb-1 ${isLight ? 'text-neutral-900' : 'text-amber-300'}`}>
          {renderInline(line.slice(4), isLight)}
        </h4>
      );
    } else if (line.startsWith('## ')) {
      elements.push(
        <h3 key={idx} className={`font-extrabold text-sm mt-2 mb-1 ${isLight ? 'text-neutral-900' : 'text-white'}`}>
          {renderInline(line.slice(3), isLight)}
        </h3>
      );
    } else {
      elements.push(
        <p key={idx} className="leading-relaxed my-1">
          {renderInline(line, isLight)}
        </p>
      );
    }
  });

  flushList('end');
  return <div className="space-y-0.5 text-xs">{elements}</div>;
};
