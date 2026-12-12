/** The Dental Lab plan (the API's DENTAL_LAB_PRICES): ₹1,500 a month or ₹15,000 a year, after a 10-day trial. */
export const LAB_MONTHLY = 1500;
export const LAB_ANNUAL = 15000;
export const labInr = (value: number) => `₹${value.toLocaleString("en-IN")}`;
