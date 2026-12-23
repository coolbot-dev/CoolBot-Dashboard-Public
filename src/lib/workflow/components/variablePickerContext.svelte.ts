// Context for tracking the currently focused field that can receive variable insertions

interface FocusedField {
	element: HTMLTextAreaElement | HTMLInputElement;
	insert: (variable: string) => void;
}

let focusedField: FocusedField | null = $state(null);

export function setFocusedField(field: FocusedField | null) {
	focusedField = field;
}

export function getFocusedField(): FocusedField | null {
	return focusedField;
}

export function insertIntoFocusedField(variable: string): boolean {
	if (focusedField) {
		focusedField.insert(variable);
		return true;
	}
	return false;
}

