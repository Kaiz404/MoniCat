import { Redirect } from 'expo-router';

/** Home and Profile link here; budgets are edited on `/budget/edit`. */
export default function BudgetListRedirect() {
  return <Redirect href="/budget/edit" />;
}
