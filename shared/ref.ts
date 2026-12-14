// The words of a place: an item's id, or a ref below it (`item/part`).

/** The item a place is of: the whole of it, or what is before its `/`. */
export const itemOf = (place: string): string => place.split('/')[0]!
