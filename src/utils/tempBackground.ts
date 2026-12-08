let temp = false;
export const markTempBackground = () => {
  temp = true;
};
export const clearTempBackground = () => {
  temp = false;
};
export const isTempBackground = () => temp;
