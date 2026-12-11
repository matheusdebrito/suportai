import {useId} from 'react';
import type {ReactNode} from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import {MoreHorizontal,X} from 'lucide-react';

/** Row action menu. The trigger is the compact "..." button used by lists. */
export function ActionMenu({label,children}:{label:string;children:ReactNode}){
 return <DropdownMenu.Root>
  <DropdownMenu.Trigger asChild>
   <button type="button" className="icon-button" aria-label={label} title="Ações">
    <MoreHorizontal size={18}/>
   </button>
  </DropdownMenu.Trigger>
  <DropdownMenu.Portal>
   <DropdownMenu.Content className="ui-menu" align="end" sideOffset={4}>
    {children}
   </DropdownMenu.Content>
  </DropdownMenu.Portal>
 </DropdownMenu.Root>;
}

export function MenuItem({children,onSelect,disabled,danger}:{
 children:ReactNode;
 onSelect:()=>void;
 disabled?:boolean;
 danger?:boolean;
}){
 return <DropdownMenu.Item
  className={'ui-menu-item'+(danger?' danger':'')}
  disabled={disabled}
  onSelect={()=>{if(!disabled)onSelect();}}>
  {children}
 </DropdownMenu.Item>;
}

export function MenuSeparator(){return <DropdownMenu.Separator className="ui-menu-separator"/>;}

/** Accessible modal: focus trap, Escape and click-outside handled by Radix. */
export function Modal({open,onOpenChange,title,description,children,wide}:{
 open:boolean;
 onOpenChange:(open:boolean)=>void;
 title:string;
 description?:string;
 children:ReactNode;
 wide?:boolean;
}){
 const descriptionId=useId();
 return <Dialog.Root open={open} onOpenChange={onOpenChange}>
  <Dialog.Portal>
   <Dialog.Overlay className="ui-overlay"/>
   <Dialog.Content className={'ui-modal'+(wide?' wide':'')}
    aria-describedby={description?descriptionId:undefined}>
    <div className="ui-modal-header">
     <div>
      <Dialog.Title className="ui-modal-title">{title}</Dialog.Title>
      {description&&<Dialog.Description id={descriptionId} className="ui-modal-description">
       {description}
      </Dialog.Description>}
     </div>
     <Dialog.Close asChild>
      <button type="button" className="icon-button" aria-label="Fechar">
       <X size={18}/>
      </button>
     </Dialog.Close>
    </div>
    <div className="ui-modal-body">{children}</div>
   </Dialog.Content>
  </Dialog.Portal>
 </Dialog.Root>;
}
