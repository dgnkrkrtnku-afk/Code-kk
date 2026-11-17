let draft: { name: string; text: string } = { name: '', text: '' };
export const setDocDraft = (d: { name: string; text: string }) => { draft = d; };
export const getDocDraft = () => draft;
export const clearDocDraft = () => { draft = { name: '', text: '' }; };
