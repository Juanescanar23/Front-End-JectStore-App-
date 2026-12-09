import { gql } from "@apollo/client";

/** Shop sign-up. It never reads customer tokens back into the storefront. */
export const CUSTOMER_REGISTRATION = gql`
  mutation registerCustomer($input: SignUpInput!) {
    customerSignUp(input: $input) {
      success
      message
    }
  }
`;
