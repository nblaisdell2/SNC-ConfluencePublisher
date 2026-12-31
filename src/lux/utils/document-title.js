import {isServer} from 'lit';

export function setDocumentTitle(title) {
  if (!isServer) {
    document.title = title;
  }
}
