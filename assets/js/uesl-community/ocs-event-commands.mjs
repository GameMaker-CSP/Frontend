// Adapted from Open Coding Society Pages' announcement-calendar/calendar-command.js
// and calendar-model.js. The UESL composer uses the same slash menu with event and album slots.
const SLASH_COMMANDS = [
  { name: 'event', hint: 'Schedule or edit a gathering' },
  { name: 'photo', hint: 'Choose an event album' },
];

export function matchSlashCommands(text) {
  const match = String(text || '').match(/^\/([\w-]*)$/);
  if (!match) return null;
  const typed = match[1].toLowerCase();
  return SLASH_COMMANDS.filter((command) => command.name.startsWith(typed));
}

// "/due Unit 3 FRQ" → { command, rest: 'Unit 3 FRQ' } so text typed after the
// command name pre-fills the title slot.
export function parseSlashInput(text) {
  const match = String(text || '').match(/^\/([\w-]+)\s*(.*)$/s);
  const command = match && SLASH_COMMANDS.find((c) => c.name === match[1].toLowerCase());
  return command ? { command, rest: match[2].trim() } : null;
}

function setFilled(button, on) {
  button.classList.toggle('accent', on);
  button.classList.toggle('fill', on);
}

export function attachEventCommands(input, container, submit) {
  let menu = null;
  function closeMenu() {
    menu?.el.remove();
    menu = null;
  }

  // A row of command buttons, with the highlighted command's hint under it.
  function renderMenu(commands) {
    closeMenu();
    const el = document.createElement('div');
    el.className = 'ocs__callout ocs__keypoints';
    const list = document.createElement('div');
    list.className = 'ocs__links';
    list.setAttribute('role', 'listbox');
    list.setAttribute('aria-label', 'Slash commands');
    commands.forEach((command, i) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'ocs__btn small';
      item.setAttribute('role', 'option');
      item.title = command.hint;
      item.textContent = `/${command.name}`;
      item.addEventListener('click', () => open(command));
      item.addEventListener('mouseenter', () => highlight(i));
      list.appendChild(item);
    });
    const hint = document.createElement('div');
    el.append(list, hint);
    container.prepend(el);
    menu = { el, items: [...list.children], commands, hint, index: 0 };
    highlight(0);
  }

  function highlight(index) {
    if (!menu) return;
    menu.index = (index + menu.items.length) % menu.items.length;
    menu.items.forEach((item, i) => {
      item.setAttribute('aria-selected', String(i === menu.index));
      setFilled(item, i === menu.index);
    });
    menu.hint.textContent = menu.commands[menu.index].hint;
  }

  function onComposerInput() {
    const commands = matchSlashCommands(input.value.trim());
    if (commands && commands.length) renderMenu(commands); else closeMenu();
  }


  function open(command) {
    closeMenu();
    input.value = '/' + command.name;
    submit();
  }
  input.addEventListener('input', onComposerInput);
  input.addEventListener('keydown', event => {
    if (!menu || !['ArrowDown', 'ArrowUp', 'Enter', 'Tab', 'Escape'].includes(event.key)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.key === 'ArrowDown') highlight(menu.index + 1);
    else if (event.key === 'ArrowUp') highlight(menu.index - 1);
    else if (event.key === 'Escape') closeMenu();
    else open(menu.commands[menu.index]);
  }, true);
  input.closest('dialog').addEventListener('close', closeMenu);
}
