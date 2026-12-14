import { gql } from "@apollo/client";

export const GET_STOREFRONT_CATEGORY_METADATA = gql`
  query StorefrontCategoryMetadata($getCategoryTree: Boolean) {
    homeCategories(getCategoryTree: $getCategoryTree) {
      id position logoPath logoUrl bannerUrl status name slug urlPath description metaTitle metaDescription
      children {
        id position logoPath logoUrl bannerUrl status name slug urlPath description metaTitle metaDescription
        children { id position logoPath logoUrl bannerUrl status name slug urlPath description metaTitle metaDescription }
      }
    }
  }
`;

export const GET_TREE_CATEGORIES = gql`
  query homeCategories($getCategoryTree: Boolean) {
    homeCategories(getCategoryTree: $getCategoryTree) {
      id
      position
      logoPath
      logoUrl
      status
      name
      slug
      urlPath
      description
      metaTitle
      children {
        id
        position
        logoPath
        logoUrl
        status
        name
        slug
        urlPath
        description
        metaTitle
        children {
          id
          position
          logoPath
          logoUrl
          status
          name
          slug
          urlPath
          description
          metaTitle
        }
      }
    }
  }
`;
