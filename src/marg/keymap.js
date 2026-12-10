export const keymap = {
 '*':'Add Return Item',
 'F1':'Change Company','Ctrl+u':'Change User','Alt+Insert':'Counter Challan',
 'Ctrl+F7':'Sale Bill','Ctrl+F3':'Modify Bill','Ctrl+F9':'Bill-Adjustments',
 'Ctrl+i':'Items','Ctrl+l':'Parties','Shift+F12':'Calendar','F12':'Calculator',
 'Ctrl+F1':'Personal Directory','Ctrl+F11':'Printer Setup','Ctrl+j':'Change Company',
 'Ctrl+F12':'Standard Narration','Ctrl+s':'Save','Ctrl+q':'Exit',
 'Alt+v':'Voucher Entry','Alt+i':'Single Entry','Alt+u':'Cheques/Cash',
 'Alt+q':'P.D. Cheques/Cash','Alt+l':'All Ledgers','Alt+o':'Outstandings',
 'Alt+e':'Quotations/Estimates'
}
export function chord(e) {
 return (e.ctrlKey?'Ctrl+':'')+(e.altKey?'Alt+':'')+(e.shiftKey?'Shift+':'')+(e.key.length===1?e.key.toLowerCase():e.key)
}
export function keyboard(e, open, back) {
 if(e.defaultPrevented)return
 const action=e.key==='*'?keymap['*']:keymap[chord(e)]
 if(action==='Add Return Item'){if(document.querySelector('form[data-quotation]')){e.preventDefault();window.dispatchEvent(new Event('marg-return-item'))}return}
 if(action){ e.preventDefault(); const picker=action==='Items'?document.querySelector('form [aria-label="Item 1"]'):action==='Parties'?document.querySelector('form [aria-label="Party"]'):null;if(picker){picker.focus();return}if(action==='Save') {
 const form=document.querySelector('form'); if(form) form.requestSubmit(); else open('Flush Memory')
 } else open(action); return }
 if(e.key==='Insert'&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&document.querySelector('form [data-grid]')){e.preventDefault();window.dispatchEvent(new Event('marg-add-item'));return}
 if(e.key==='Escape'){e.preventDefault();back();return}
 const scope=e.target.closest('[role="menu"], [data-grid], form')
 if(!scope)return
 const sel='input:not([disabled]),select,textarea,button:not([disabled]):not([tabindex="-1"]),[tabindex="0"]'
 const fields=[...scope.querySelectorAll(sel)]
 const index=fields.indexOf(e.target)
 if(e.key==='Enter'&&!['BUTTON','TEXTAREA'].includes(e.target.tagName)) {
 e.preventDefault()
 if(index+1<fields.length){fields[index+1]?.focus()}
 else if(scope.hasAttribute('data-grid')){const form=scope.closest('form');if(form){const all=[...form.querySelectorAll(sel)],pos=all.indexOf(e.target);if(pos!==-1&&pos+1<all.length)all[pos+1]?.focus()}}
 }
 if(scope.getAttribute('role')==='menu'&&['ArrowDown','ArrowUp','Home','End'].includes(e.key)){
 e.preventDefault();fields[e.key==='Home'?0:e.key==='End'?fields.length-1:(index+(e.key==='ArrowDown'?1:-1)+fields.length)%fields.length]?.focus()
 }
}
