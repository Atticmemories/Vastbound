def test_metadata_gateway_search():
    from server import metadata_gateway
    results = metadata_gateway.search_catalog("Matrix", "Movie")
    assert isinstance(results, list)
