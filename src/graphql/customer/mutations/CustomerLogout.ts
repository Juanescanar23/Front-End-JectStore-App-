import { gql } from "@apollo/client";

export const CUSTOMER_LOGOUT = gql`
  mutation createLogout {
    customerLogout {
      success
      message
    }
  }
`;
